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

export interface DemographicsSyncResult {
  complete: boolean;
  bonusHints: number;
  dailyHintLimit: number;
  ageGroup?: string;
  gender?: string;
  location?: string;
  displayName?: string;
  updatedAt?: string | null;
}

export class DemographicsSyncError extends Error {
  readonly httpStatus: number | null;
  constructor(message: string, httpStatus: number | null = null) {
    super(message);
    this.name = 'DemographicsSyncError';
    this.httpStatus = httpStatus;
  }
}

async function demographicsAuthHeaders(): Promise<Record<string, string>> {
  const { getFirebaseIdToken } = await import('./googleAuth');
  const token = await getFirebaseIdToken(true).catch(() => null) ?? await getFirebaseIdToken();
  if (!token) {
    throw new DemographicsSyncError('Chưa có phiên đăng nhập Google hợp lệ (token hết hạn hoặc chưa tải xong) — hãy đăng nhập lại rồi thử Lưu lần nữa.', null);
  }
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

async function parseDemographicsBody(resp: Response): Promise<{ ok?: boolean; data?: DemographicsSyncResult; updatedAt?: string | null; error?: { code?: string; message?: string } }> {
  const text = await resp.text().catch(() => '');
  try { return text ? JSON.parse(text) : {}; } catch { return {}; }
}

/**
 * Loads the demographics record persisted in D1 for the signed-in user
 * (`GET /api/demographics`). This is the ONLY source of truth across
 * logout/login and devices — the localStorage record is just an offline
 * cache. Throws DemographicsSyncError with the HTTP status on failure
 * (never resolves to a silent null that callers could mistake for success).
 */
export async function fetchMyDemographicsFromServer(): Promise<DemographicsSyncResult> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    throw new DemographicsSyncError('Môi trường này không kết nối được máy chủ.', null);
  }
  const headers = await demographicsAuthHeaders();
  const resp = await fetch('/api/demographics', { method: 'GET', headers, cache: 'no-store' });
  const json = await parseDemographicsBody(resp);
  if (!resp.ok || !json.ok || !json.data) {
    throw new DemographicsSyncError(`HTTP ${resp.status} — ${json.error?.message ?? 'Không tải được thông tin nhân khẩu học đã lưu.'}`, resp.status);
  }
  return { ...json.data, updatedAt: json.updatedAt ?? json.data.updatedAt ?? null };
}

/** Age + gender + location all filled (the +10 Word-Break hints/day condition). */
export function isDemographicsComplete(data: UserDemographics): boolean {
  return Boolean(data.ageGroup?.trim() && data.gender?.trim() && data.location?.trim());
}

/**
 * Syncs the voluntary demographics record to D1 (`POST /api/demographics`,
 * Pages Worker) so it feeds the brand demographics report and unlocks the
 * +10 hints/day bonus. Best-effort: the local record stays authoritative
 * on this device when offline. Returns null when not signed in / unreachable.
 */
export async function syncDemographicsToServer(data: UserDemographics): Promise<DemographicsSyncResult> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    throw new DemographicsSyncError('Môi trường này không kết nối được máy chủ.', null);
  }
  const headers = await demographicsAuthHeaders();
  let resp: Response;
  try {
    resp = await fetch('/api/demographics', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ageGroup: data.ageGroup ?? '', gender: data.gender ?? '', location: data.location ?? '' }),
    });
  } catch (error) {
    throw new DemographicsSyncError(`Lỗi mạng khi lưu nhân khẩu học: ${error instanceof Error ? error.message : String(error)}`, null);
  }
  const json = await parseDemographicsBody(resp);
  if (!resp.ok || !json.ok || !json.data) {
    throw new DemographicsSyncError(`HTTP ${resp.status} — ${json.error?.message ?? 'Không lưu được nhân khẩu học vào D1.'}`, resp.status);
  }
  return { ...json.data, updatedAt: json.updatedAt ?? json.data.updatedAt ?? null };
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

interface BrandDemographicsCapBreach {
  included: DemographicRecord[];
  suppressed: boolean;
}

/**
 * Brand-safe demographics: canonical dedupe by Google `sub`, then a small-cell
 * privacy cap — cohorts under 5 unique users are suppressed (all buckets show
 * Unspecified) so a brand report never leaks a slice that identifies someone.
 */
function applyBrandPrivacyCap(records: readonly DemographicRecord[], minCohort = 5): BrandDemographicsCapBreach {
  if (records.length >= minCohort) return { included: [...records], suppressed: false };
  return { included: records.map((r) => ({ sub: r.sub })), suppressed: true };
}

/** Canonical person count for a brand report: unique Google `sub` values only. */
export function countUniqueGoogleSubs(
  users: readonly { googleSub: string }[]
): number {
  const seen = new Set<string>();
  for (const u of users) {
    const sub = u.googleSub?.trim();
    if (sub) seen.add(sub);
  }
  return seen.size;
}

export interface BrandDemographicReport {
  summary: DemographicSummary;
  suppressedSmallCohort: boolean;
  minCohort: number;
  /** Share of unique users who named a profile (Tên · Name coverage). */
  nameCoveragePct: number;
  /** Aggregate retention signal (giờ · hours), deduped by Google `sub`. */
  retention: { usersWithRetention: number; avgRetentionHours: number; totalRetentionHours: number };
  /** Route/menu engagement on this device (destination surfaces). */
  routeEngagement: Array<{
    tab: string;
    labelVi: string;
    labelEn: string;
    visits: number;
    sharePercent: number;
    avgDwellSeconds: number;
  }>;
  /** Bilingual plain-text summary ready to paste into a brand email/report. */
  summaryText: string;
}

const BRAND_REPORT_MIN_COHORT = 5;

export function buildBrandDemographicReport(opts: {
  users: readonly { googleSub: string; name?: string; ageGroup?: string; gender?: string; location?: string; retentionHours?: number }[];
  mine?: MyDemographicsRecord | null;
  routeEngagement?: ReadonlyArray<{ tab: string; labelVi: string; labelEn: string; visits: number; sharePercent: number; avgDwellSeconds: number }>;
  locale: 'vi' | 'en';
  campaignLabel?: string;
  periodLabel?: string;
}): BrandDemographicReport {
  const deduped = buildDemographicRecords(opts.users, opts.mine);
  const { included, suppressed } = applyBrandPrivacyCap(deduped, BRAND_REPORT_MIN_COHORT);
  const summary = aggregateDemographics(included);

  const nameCoveragePct =
    summary.totalUsers > 0 ? Math.round((summary.namedUsers / summary.totalUsers) * 1000) / 10 : 0;

  // Retention deduped by Google sub: later rows for the same sub keep the max.
  const retentionBySub = new Map<string, number>();
  for (const u of opts.users) {
    const sub = u.googleSub?.trim();
    if (!sub) continue;
    const h = typeof u.retentionHours === 'number' && Number.isFinite(u.retentionHours) ? u.retentionHours : 0;
    retentionBySub.set(sub, Math.max(retentionBySub.get(sub) ?? 0, h));
  }
  if (opts.mine?.sub && !retentionBySub.has(opts.mine.sub)) retentionBySub.set(opts.mine.sub, 0);
  const retentionValues = [...retentionBySub.values()];
  const totalRetentionHours = Math.round(retentionValues.reduce((s, v) => s + v, 0) * 10) / 10;
  const retention = {
    usersWithRetention: retentionValues.filter((v) => v > 0).length,
    avgRetentionHours:
      retentionValues.length > 0
        ? Math.round((retentionValues.reduce((s, v) => s + v, 0) / retentionValues.length) * 10) / 10
        : 0,
    totalRetentionHours,
  };

  const routeEngagement = (opts.routeEngagement ?? []).slice(0, 6);
  const topLine = (b: DemographicBucket) => `${b.en} ${b.count} (${b.pct}%)`;
  const lines: string[] = [
    opts.locale === 'vi'
      ? `Thống kê nhân khẩu học — ${opts.campaignLabel ?? 'Chiến dịch brand'}${opts.periodLabel ? ` (${opts.periodLabel})` : ''}`
      : `Demographic analytics — ${opts.campaignLabel ?? 'Brand campaign'}${opts.periodLabel ? ` (${opts.periodLabel})` : ''}`,
    opts.locale === 'vi'
      ? `Người dùng duy nhất (Google Sub ID): ${summary.totalUsers} · Độ phủ Tên: ${nameCoveragePct}%`
      : `Unique users (Google Sub ID): ${summary.totalUsers} · Name coverage: ${nameCoveragePct}%`,
    `${opts.locale === 'vi' ? 'Nhóm tuổi' : 'Age groups'}: ${summary.ageBreakdown.map(topLine).join(' · ')}`,
    `${opts.locale === 'vi' ? 'Giới tính' : 'Gender'}: ${summary.genderBreakdown.map(topLine).join(' · ')}`,
    `${opts.locale === 'vi' ? 'Nơi ở nổi bật' : 'Top locations'}: ${summary.topLocations.map(topLine).join(' · ')}`,
    opts.locale === 'vi'
      ? 'Lưu giữ trung bình: ' + retention.avgRetentionHours + ' giờ · ' + retention.usersWithRetention + ' người dùng có dữ liệu lưu giữ'
      : 'Average retention: ' + retention.avgRetentionHours + ' hours · ' + retention.usersWithRetention + ' users with retention data',
  ];
  if (routeEngagement.length) {
    lines.push(
      `${opts.locale === 'vi' ? 'Tương tác tuyến đích' : 'Destination route engagement'}: ${routeEngagement
        .map((r) => `${opts.locale === 'vi' ? r.labelVi : r.labelEn} ${r.visits} (${r.sharePercent}%)`)
        .join(' · ')}`
    );
  }
  if (suppressed) {
    lines.push(
      opts.locale === 'vi'
        ? `Quyền riêng tư: nhóm dưới ${BRAND_REPORT_MIN_COHORT} người dùng đã được ẩn chi tiết (hiện “Chưa cập nhật”).`
        : `Privacy: cohorts under ${BRAND_REPORT_MIN_COHORT} users have detail suppressed (shown as “Unspecified”).`
    );
  }

  return { summary, suppressedSmallCohort: suppressed, minCohort: BRAND_REPORT_MIN_COHORT, nameCoveragePct, retention, routeEngagement, summaryText: lines.join('\n') };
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
