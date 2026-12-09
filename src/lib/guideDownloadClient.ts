import { getFirebaseIdToken, type GoogleUserProfile } from './googleAuth';
import { getCurrentSurface } from './syncEngine';
import {
  BILINGUAL_USER_GUIDES,
  buildBilingualGuideMarkdown,
  buildBilingualGuidePrintableHtml,
  buildGuideDownloadFilename,
  generateAlphanumericTrackingCode,
} from '../data/bilingualUserGuides';
import type {
  GuideDownloadAnalyticsSummary,
  GuideDownloadFormat,
  GuideDownloadLogEntry,
  UserGuideRoleId,
} from '../types/userGuide';

const GUIDE_DOWNLOADS_STORAGE_KEY = 'pinnote_guide_download_logs_v1';

/**
 * Optional cross-origin backend base for guide telemetry (e.g. a separately
 * deployed `server.ts`). Unset (default) keeps same-origin `/api/...` calls —
 * on the static GitHub Pages build those fail cleanly and downloads fall back
 * to device-local `origin:'local'` rows. When set at build time
 * (`VITE_GUIDE_API_BASE_URL=https://api.example.com`) the backend must also
 * allow this site's origin via `GUIDE_API_ALLOWED_ORIGINS` (see README).
 */
const GUIDE_API_BASE_URL = (
  (import.meta.env.VITE_GUIDE_API_BASE_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

export function guideApiUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return GUIDE_API_BASE_URL ? `${GUIDE_API_BASE_URL}${suffix}` : suffix;
}

const SEED_LOCAL_LOGS: GuideDownloadLogEntry[] = [
  {
    id: 'gdl-seed-01',
    trackingCode: 'A7K92M4X',
    guideRole: 'paid',
    format: 'html',
    userSub: '109283746519283746510',
    userEmail: 'minh.nguyen@studio.vn',
    userName: 'Minh Nguyen',
    userPlanTier: 'Lifetime',
    downloadUrl: '/api/guides/download?guide=paid&code=A7K92M4X&format=html',
    downloadedAt: '2026-05-10T08:42:15.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-02',
    trackingCode: 'P4N8R3Q2',
    guideRole: 'admin',
    format: 'md',
    userSub: '108472910482910482910',
    userEmail: 'tamsudev.com@gmail.com',
    userName: 'Tam Su (Founder)',
    userPlanTier: 'Lifetime',
    downloadUrl: '/api/guides/download?guide=admin&code=P4N8R3Q2&format=md',
    downloadedAt: '2026-05-10T07:18:04.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-03',
    trackingCode: 'F6T2W9H5',
    guideRole: 'free',
    format: 'html',
    userSub: '103948576102938475602',
    userEmail: 'an.le@product.co',
    userName: 'An Le',
    userPlanTier: 'Free',
    downloadUrl: '/api/guides/download?guide=free&code=F6T2W9H5&format=html',
    downloadedAt: '2026-05-09T19:54:31.000Z',
    surface: 'extension',
    origin: 'seed',
    isSample: true,
  },
  {
    id: 'gdl-seed-04',
    trackingCode: 'G3X7C5K8',
    guideRole: 'guest',
    format: 'md',
    userSub: '114829301948273645129',
    userEmail: 'linh.tran@designlab.io',
    userName: 'Linh Tran',
    userPlanTier: 'Pro Yearly',
    downloadUrl: '/api/guides/download?guide=guest&code=G3X7C5K8&format=md',
    downloadedAt: '2026-05-09T15:11:20.000Z',
    surface: 'pwa',
    origin: 'seed',
    isSample: true,
  },
];

function summarizeLogs(logs: GuideDownloadLogEntry[]): GuideDownloadAnalyticsSummary {
  const byRole: Record<UserGuideRoleId, number> = {
    admin: 0,
    paid: 0,
    free: 0,
    guest: 0,
  };
  const uniqueSubs = new Set<string>();
  const deduped: GuideDownloadLogEntry[] = [];
  const seenKeys = new Set<string>();
  let sampleCount = 0;
  let totalDownloads = 0;

  for (const item of logs) {
    const key = `${item.trackingCode}:${item.guideRole}:${item.userSub}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(item);
    // Sample/demo rows stay visible in the table (badged) but never count.
    if (item.isSample || item.origin === 'seed') {
      sampleCount += 1;
      continue;
    }
    totalDownloads += 1;
    byRole[item.guideRole] = (byRole[item.guideRole] ?? 0) + 1;
    uniqueSubs.add(item.userSub);
  }

  deduped.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));

  return {
    totalDownloads,
    uniqueUsers: uniqueSubs.size,
    byRole,
    sampleCount,
    logs: deduped.slice(0, 200),
  };
}

export function loadLocalGuideDownloadLogs(): GuideDownloadLogEntry[] {
  try {
    const raw = window.localStorage.getItem(GUIDE_DOWNLOADS_STORAGE_KEY);
    if (!raw) return SEED_LOCAL_LOGS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_LOCAL_LOGS;
    return parsed as GuideDownloadLogEntry[];
  } catch {
    return SEED_LOCAL_LOGS;
  }
}

export function loadLocalGuideDownloadAnalytics(): GuideDownloadAnalyticsSummary {
  return summarizeLogs(loadLocalGuideDownloadLogs());
}

function saveLocalGuideDownloadEntry(entry: GuideDownloadLogEntry): GuideDownloadAnalyticsSummary {
  const current = loadLocalGuideDownloadLogs();
  const next = [entry, ...current].slice(0, 250);
  try {
    window.localStorage.setItem(GUIDE_DOWNLOADS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota
  }
  return summarizeLogs(next);
}

function triggerBrowserFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface GuideDownloadResult {
  ok: boolean;
  entry?: GuideDownloadLogEntry;
  analytics?: GuideDownloadAnalyticsSummary;
  errorMessage?: string;
}

/**
 * Login-gated Bilingual User Guide download with unique 8-char alphanumeric tracking code.
 * Calls POST /api/guides/download with verified Google ID token and falls back cleanly in offline/local preview.
 */
export async function requestAuthenticatedGuideDownload(
  profile: GoogleUserProfile,
  guideRole: UserGuideRoleId,
  format: GuideDownloadFormat,
  userPlanTier: string
): Promise<GuideDownloadResult> {
  const trackingCode = generateAlphanumericTrackingCode();
  const surface = getCurrentSurface();
  const idToken = await getFirebaseIdToken();

  if (idToken) {
    try {
      const resp = await fetch(
        guideApiUrl(`/api/guides/download?guide=${encodeURIComponent(guideRole)}&code=${encodeURIComponent(trackingCode)}&format=${encodeURIComponent(format)}`),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            guide: guideRole,
            code: trackingCode,
            format,
            planTier: userPlanTier,
            surface,
          }),
        }
      );

      if (resp.ok) {
        const json = (await resp.json()) as {
          ok: boolean;
          data?: {
            entry: GuideDownloadLogEntry;
            filename: string;
            mimeType: string;
            content: string;
          };
        };
        if (json.ok && json.data?.entry && json.data.content) {
          triggerBrowserFileDownload(
            json.data.filename,
            json.data.content,
            json.data.mimeType
          );
          const analytics = saveLocalGuideDownloadEntry(json.data.entry);
          return {
            ok: true,
            entry: json.data.entry,
            analytics,
          };
        }
      }
    } catch {
      // Fallback cleanly to signed-in local bundle generation when offline
    }
  }

  // Signed-in resilient fallback (still requires verified GoogleUserProfile in UI)
  const downloadedAt = new Date().toISOString();
  const downloadUrl = `/api/guides/download?guide=${encodeURIComponent(guideRole)}&code=${encodeURIComponent(trackingCode)}&format=${encodeURIComponent(format)}`;
  const guide = BILINGUAL_USER_GUIDES[guideRole];
  const meta = {
    trackingCode,
    userEmail: profile.email,
    downloadedAt,
    downloadUrl,
  };
  const content =
    format === 'md'
      ? buildBilingualGuideMarkdown(guide, meta)
      : buildBilingualGuidePrintableHtml(guide, meta);
  const filename = buildGuideDownloadFilename(guideRole, trackingCode, format);
  const mimeType =
    format === 'md' ? 'text/markdown;charset=utf-8' : 'text/html;charset=utf-8';

  triggerBrowserFileDownload(filename, content, mimeType);

  const entry: GuideDownloadLogEntry = {
    id: `gdl-local-${Date.now()}-${trackingCode.toLowerCase()}`,
    trackingCode,
    guideRole,
    format,
    userSub: profile.sub,
    userEmail: profile.email,
    userName: profile.name,
    userPlanTier,
    downloadUrl,
    downloadedAt,
    surface,
    origin: 'local',
    isSample: false,
  };
  const analytics = saveLocalGuideDownloadEntry(entry);

  return {
    ok: true,
    entry,
    analytics,
  };
}

/**
 * Fetches live Admin Guide Download Analytics from /api/admin/guide-downloads (Admin RBAC)
 * and merges with locally recorded events for instant visibility.
 */
export async function fetchAdminGuideDownloadAnalytics(): Promise<GuideDownloadAnalyticsSummary> {
  const localLogs = loadLocalGuideDownloadLogs();
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    return summarizeLogs(localLogs);
  }

  try {
    const resp = await fetch(guideApiUrl('/api/admin/guide-downloads'), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) {
      return summarizeLogs(localLogs);
    }
    const json = (await resp.json()) as {
      ok: boolean;
      data?: GuideDownloadAnalyticsSummary;
    };
    if (json.ok && json.data?.logs) {
      return summarizeLogs([...json.data.logs, ...localLogs]);
    }
  } catch {
    // keep local logs
  }

  return summarizeLogs(localLogs);
}
