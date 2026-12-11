import { getFirebaseIdToken } from './googleAuth';
import {
  EMPTY_NETLOG_SUMMARY,
  type NetLogApiResponse,
  type NetLogTransactionType,
} from '../types/netlog';

export interface NetLogQuery {
  type?: 'ALL' | NetLogTransactionType;
  limit?: number;
  search?: string;
}

const UNCONFIGURED_RESPONSE: NetLogApiResponse = {
  ok: true,
  configured: false,
  summary: EMPTY_NETLOG_SUMMARY,
  transactions: [],
};

/**
 * Fetches NetLog transactions through the same-origin Worker proxy
 * (`GET /api/netlog/transactions`). The GAS URL/token stay server-side;
 * the browser only sends the shared SSO Firebase Bearer token.
 * Throws a user-facing Error on failure (callers render the error banner).
 */
export async function fetchNetLogTransactions(query: NetLogQuery = {}): Promise<NetLogApiResponse> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    return UNCONFIGURED_RESPONSE;
  }
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google để đồng bộ NetLog. · Please sign in with Google to sync NetLog.');
  }

  const params = new URLSearchParams();
  params.set('type', query.type || 'ALL');
  params.set('limit', String(query.limit ?? 200));
  if (query.search && query.search.trim()) params.set('search', query.search.trim());

  let resp: Response;
  try {
    resp = await fetch(`/api/netlog/transactions?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Không kết nối được máy chủ NetLog — thử lại sau. · Could not reach the NetLog server — retry later.');
  }

  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    configured?: boolean;
    statsSince?: unknown;
    summary?: NetLogApiResponse['summary'];
    transactions?: NetLogApiResponse['transactions'];
    error?: { code?: string; message?: string } | string;
  } | null;
  if (!resp.ok || !json?.ok) {
    const code = json && typeof json.error === 'object' ? json.error?.code : undefined;
    const serverMessage =
      typeof json?.error === 'string' ? json.error : json?.error?.message;
    throw new Error(
      serverMessage
        ? code
          ? `${serverMessage} (${code})`
          : serverMessage
        : `Không tải được dữ liệu sao kê (HTTP ${resp.status}) — thử lại sau. · Could not load statement data (HTTP ${resp.status}) — retry later.`
    );
  }
  return {
    ok: true,
    configured: json.configured !== false,
    statsSince: typeof json.statsSince === 'string' ? json.statsSince : null,
    summary: json.summary ?? EMPTY_NETLOG_SUMMARY,
    transactions: Array.isArray(json.transactions) ? json.transactions : [],
  };
}

/**
 * Moves the statistics baseline for the statement surface. Ledger rows are
 * never deleted — only the aggregation start point changes. `since = null`
 * clears the baseline (back to all-time figures).
 */
export async function resetNetLogStats(since: string | null): Promise<string | null> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    throw new Error('Không đặt lại thống kê ngoài trình duyệt web. · Cannot reset statistics outside the web browser.');
  }
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google để đặt lại thống kê. · Please sign in with Google to reset statistics.');
  }
  let resp: Response;
  try {
    resp = await fetch('/api/netlog/stats-reset', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ since }),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ sao kê — thử lại sau. · Could not reach the statement server — retry later.');
  }
  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    data?: { statsSince?: string | null };
    error?: { code?: string; message?: string } | string;
  } | null;
  if (!resp.ok || !json?.ok) {
    const code = json && typeof json.error === 'object' ? json.error?.code : undefined;
    const serverMessage = typeof json?.error === 'string' ? json.error : json?.error?.message;
    throw new Error(
      serverMessage
        ? code
          ? `${serverMessage} (${code})`
          : serverMessage
        : `Không đặt lại được thống kê (HTTP ${resp.status}) — thử lại sau. · Could not reset statistics (HTTP ${resp.status}) — retry later.`
    );
  }
  return typeof json.data?.statsSince === 'string' ? json.data.statsSince : null;
}

/**
 * Saves a manual category label for one transaction. Labels live in
 * pinnotedb (netlog_labels) via the Worker — the HSBC source sheet is
 * read-only and never written by this app.
 */
export async function saveNetLogCategory(txId: string, category: string): Promise<void> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    throw new Error('Không lưu được nhãn ngoài trình duyệt web. · Cannot save labels outside the web browser.');
  }
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google để gắn nhãn. · Please sign in with Google to label transactions.');
  }
  let resp: Response;
  try {
    resp = await fetch('/api/netlog/transactions/category', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ txId, category }),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ sao kê — thử lại sau. · Could not reach the statement server — retry later.');
  }
  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    error?: { code?: string; message?: string } | string;
  } | null;
  if (!resp.ok || !json?.ok) {
    const code = json && typeof json.error === 'object' ? json.error?.code : undefined;
    const serverMessage = typeof json?.error === 'string' ? json.error : json?.error?.message;
    throw new Error(
      serverMessage
        ? code
          ? `${serverMessage} (${code})`
          : serverMessage
        : `Không lưu được nhãn (HTTP ${resp.status}) — thử lại sau. · Could not save the label (HTTP ${resp.status}) — retry later.`
    );
  }
}
