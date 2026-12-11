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
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Không kết nối được máy chủ NetLog — thử lại sau. · Could not reach the NetLog server — retry later.');
  }

  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    configured?: boolean;
    summary?: NetLogApiResponse['summary'];
    transactions?: NetLogApiResponse['transactions'];
    error?: { code?: string; message?: string };
  } | null;
  if (!resp.ok || !json?.ok) {
    const message =
      json?.error?.message ||
      'Không tải được dữ liệu NetLog — thử lại sau. · Could not load NetLog data — retry later.';
    throw new Error(message);
  }
  return {
    ok: true,
    configured: json.configured !== false,
    summary: json.summary ?? EMPTY_NETLOG_SUMMARY,
    transactions: Array.isArray(json.transactions) ? json.transactions : [],
  };
}
