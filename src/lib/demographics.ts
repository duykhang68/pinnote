/**
 * Demographic analytics keyed by Google `sub` (the canonical user key).
 *
 * Google/Firebase sign-in only provides name/email/picture/`sub` — age,
 * gender and location are NOT available from the profile. They are therefore
 * collected only from voluntary self-service input (Auth view form, stored
 * per-sub on this device with consent) and from optional fields already on
 * directory records. Missing values are reported as
 * “Chưa cập nhật · Unspecified”, never invented. Records are deduplicated
 * by `sub` before aggregation so multi-session/multi-device rows for the
 * same account count exactly once.
 */

export interface UserDemographics {
  ageGroup?: string;
  gender?: string;
  location?: string;
}

export interface DemographicRecord extends UserDemographics {
  sub: string;
  name?: string;
}

export const AGE_GROUPS: readonly { key: string; vi: string; en: string }[] = [
  { key: 'under-18', vi: 'Dưới 18', en: 'Under 18' },
  { key: '18-24', vi: '18–24 tuổi', en: '18–24' },
  { key: '25-34', vi: '25–34 tuổi', en: '25–34' },
  { key: '35-44', vi: '35–44 tuổi', en: '35–44' },
  { key: '45-54', vi: '45–54 tuổi', en: '45–54' },
  { key: '55+', vi: '55 tuổi trở lên', en: '55+' },
] as const;

export const GENDER_OPTIONS: readonly { value: string; vi: string; en: string }[] = [
  { value: 'female', vi: 'Nữ', en: 'Female' },
  { value: 'male', vi: 'Nam', en: 'Male' },
  { value: 'other', vi: 'Khác', en: 'Other' },
  { value: 'prefer-not-to-say', vi: 'Không muốn nêu', en: 'Prefer not to say' },
] as const;

export const UNSPECIFIED_LABEL = { vi: 'Chưa cập nhật', en: 'Unspecified' };

const MY_DEMOGRAPHICS_KEY = 'pinnote_my_demographics_v1';

export interface MyDemographicsRecord extends UserDemographics {
  sub: string;
  updatedAt: string;
}

export function loadMyDemographicsRecord(): MyDemographicsRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MY_DEMOGRAPHICS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MyDemographicsRecord;
    return parsed && typeof parsed.sub === 'string' && parsed.sub ? parsed : null;
  } catch {
    return null;
  }
}

export function saveMyDemographics(sub: string, data: UserDemographics): MyDemographicsRecord {
  const record: MyDemographicsRecord = {
    sub,
    ageGroup: data.ageGroup?.trim() || undefined,
    gender: data.gender?.trim() || undefined,
    location: data.location?.trim() || undefined,
    updatedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(MY_DEMOGRAPHICS_KEY, JSON.stringify(record));
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: { set?: (obj: Record<string, unknown>) => void } } };
    };
    g.chrome?.storage?.local?.set?.({ [MY_DEMOGRAPHICS_KEY]: record });
  } catch {
    // Ignore storage errors — the value still applies to this session's UI.
  }
  return record;
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

/**
 * Joins directory users with the signed-in user's own demographic record and
 * deduplicates by Google `sub` (later non-empty fields win per account).
 */
export function buildDemographicRecords(
  users: readonly { googleSub: string; name?: string; ageGroup?: string; gender?: string; location?: string }[],
  mine?: MyDemographicsRecord | null
): DemographicRecord[] {
  const bySub = new Map<string, DemographicRecord>();
  const upsert = (rec: DemographicRecord) => {
    const prev = bySub.get(rec.sub);
    bySub.set(rec.sub, {
      sub: rec.sub,
      name: prev?.name || rec.name,
      ageGroup: clean(rec.ageGroup) ?? prev?.ageGroup,
      gender: clean(rec.gender) ?? prev?.gender,
      location: clean(rec.location) ?? prev?.location,
    });
  };
  for (const user of users) {
    if (user.googleSub) upsert({ sub: user.googleSub, name: user.name, ageGroup: user.ageGroup, gender: user.gender, location: user.location });
  }
  if (mine?.sub) upsert({ sub: mine.sub, ageGroup: mine.ageGroup, gender: mine.gender, location: mine.location });
  return [...bySub.values()];
}

export interface DemographicBucket {
  key: string;
  vi: string;
  en: string;
  count: number;
  pct: number;
}

export interface DemographicSummary {
  totalUsers: number;
  namedUsers: number;
  coverage: { age: number; gender: number; location: number };
  ageBreakdown: DemographicBucket[];
  genderBreakdown: DemographicBucket[];
  topLocations: DemographicBucket[];
}

function pctOf(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
}

export function aggregateDemographics(records: readonly DemographicRecord[]): DemographicSummary {
  const total = records.length;

  const ageCounts = new Map<string, number>();
  for (const g of AGE_GROUPS) ageCounts.set(g.key, 0);
  let ageKnown = 0;
  for (const r of records) {
    const key = clean(r.ageGroup);
    if (key && ageCounts.has(key)) {
      ageCounts.set(key, (ageCounts.get(key) ?? 0) + 1);
      ageKnown += 1;
    }
  }
  const ageBreakdown: DemographicBucket[] = AGE_GROUPS.map((g) => ({
    key: g.key,
    vi: g.vi,
    en: g.en,
    count: ageCounts.get(g.key) ?? 0,
    pct: pctOf(ageCounts.get(g.key) ?? 0, total),
  }));
  ageBreakdown.push({
    key: '__unspecified__',
    vi: UNSPECIFIED_LABEL.vi,
    en: UNSPECIFIED_LABEL.en,
    count: total - ageKnown,
    pct: pctOf(total - ageKnown, total),
  });

  const genderByValue = new Map(GENDER_OPTIONS.map((o) => [o.value, o]));
  const genderCounts = new Map<string, number>();
  let genderKnown = 0;
  for (const r of records) {
    const key = clean(r.gender)?.toLowerCase();
    if (key && genderByValue.has(key)) {
      genderCounts.set(key, (genderCounts.get(key) ?? 0) + 1);
      genderKnown += 1;
    }
  }
  const genderBreakdown: DemographicBucket[] = GENDER_OPTIONS.map((o) => ({
    key: o.value,
    vi: o.vi,
    en: o.en,
    count: genderCounts.get(o.value) ?? 0,
    pct: pctOf(genderCounts.get(o.value) ?? 0, total),
  }));
  genderBreakdown.push({
    key: '__unspecified__',
    vi: UNSPECIFIED_LABEL.vi,
    en: UNSPECIFIED_LABEL.en,
    count: total - genderKnown,
    pct: pctOf(total - genderKnown, total),
  });

  const locationMap = new Map<string, { label: string; count: number }>();
  let locationKnown = 0;
  for (const r of records) {
    const rawLoc = clean(r.location);
    if (!rawLoc) continue;
    locationKnown += 1;
    const normalized = rawLoc.replace(/\s+/g, ' ');
    const key = normalized.toLowerCase();
    const prev = locationMap.get(key);
    if (prev && prev.count >= (locationMap.get(key)?.count ?? 0)) {
      prev.count += 1;
    } else {
      locationMap.set(key, { label: normalized, count: (prev?.count ?? 0) + 1 });
    }
  }
  const topLocations: DemographicBucket[] = [...locationMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((l) => ({ key: l.label, vi: l.label, en: l.label, count: l.count, pct: pctOf(l.count, total) }));
  topLocations.push({
    key: '__unspecified__',
    vi: UNSPECIFIED_LABEL.vi,
    en: UNSPECIFIED_LABEL.en,
    count: total - locationKnown,
    pct: pctOf(total - locationKnown, total),
  });

  return {
    totalUsers: total,
    namedUsers: records.filter((r) => clean(r.name)).length,
    coverage: {
      age: pctOf(ageKnown, total),
      gender: pctOf(genderKnown, total),
      location: pctOf(locationKnown, total),
    },
    ageBreakdown,
    genderBreakdown,
    topLocations,
  };
}
