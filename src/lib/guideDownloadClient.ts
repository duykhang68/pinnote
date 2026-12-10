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
  let totalDownloads = 0;

  for (const item of logs) {
    const key = `${item.trackingCode}:${item.guideRole}:${item.userSub}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(item);
    totalDownloads += 1;
    byRole[item.guideRole] = (byRole[item.guideRole] ?? 0) + 1;
    uniqueSubs.add(item.userSub);
  }

  deduped.sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt));

  return {
    totalDownloads,
    uniqueUsers: uniqueSubs.size,
    byRole,
    logs: deduped.slice(0, 200),
  };
}

export function loadLocalGuideDownloadLogs(): GuideDownloadLogEntry[] {
  try {
    const raw = window.localStorage.getItem(GUIDE_DOWNLOADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    // Legacy demo rows from the AI-Studio seed are never shown again.
    return (parsed as GuideDownloadLogEntry[]).filter(
      (item) => item && item.origin !== 'seed' && item.isSample !== true
    );
  } catch {
    return [];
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
