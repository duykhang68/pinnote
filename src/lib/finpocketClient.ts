import { getFirebaseIdToken } from './googleAuth';
import type { FinPocketBootstrap } from '../types/finpocket';

async function authedFetch(path: string, init?: RequestInit): Promise<Response> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    throw new Error('Vui lòng mở FinPocket trong trình duyệt web. · Please open FinPocket in a web browser.');
  }
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google để dùng FinPocket. · Please sign in with Google to use FinPocket.');
  }
  try {
    return await fetch(path, {
      ...init,
      cache: 'no-store',
      headers: { ...(init?.headers || {}), Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Không kết nối được máy chủ FinPocket — thử lại sau. · Could not reach the FinPocket server — retry later.');
  }
}

async function parseJsonOrThrow(
  resp: Response,
  fallback: string
): Promise<Record<string, unknown>> {
  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    error?: { code?: string; message?: string } | string;
    [key: string]: unknown;
  } | null;
  if (!resp.ok || !json?.ok) {
    const code = json && typeof json.error === 'object' ? json.error?.code : undefined;
    const serverMessage = typeof json?.error === 'string' ? json.error : json?.error?.message;
    throw new Error(
      serverMessage
        ? code
          ? `${serverMessage} (${code})`
          : serverMessage
        : `${fallback} (HTTP ${resp.status})`
    );
  }
  return json;
}

export async function fetchFinpocketBootstrap(): Promise<FinPocketBootstrap> {
  const resp = await authedFetch('/api/finpocket/bootstrap');
  return (await parseJsonOrThrow(resp, 'Không tải được dữ liệu FinPocket — thử lại sau. · Could not load FinPocket data — retry later.')) as unknown as FinPocketBootstrap;
}

export interface CreateFinpocketInput {
  type: 'in' | 'out';
  amount: number;
  account: string;
  categoryKey: string;
  note: string;
}

export async function createFinpocketTransaction(input: CreateFinpocketInput): Promise<string> {
  const resp = await authedFetch('/api/finpocket/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const json = (await parseJsonOrThrow(
    resp,
    'Không lưu được giao dịch — thử lại sau. · Could not save the transaction — retry later.'
  )) as { data?: { messageId?: string } };
  return json.data?.messageId || '';
}

export async function deleteFinpocketTransaction(messageId: string): Promise<void> {
  const resp = await authedFetch(`/api/finpocket/transactions/${encodeURIComponent(messageId)}`, { method: 'DELETE' });
  await parseJsonOrThrow(resp, 'Không xoá được giao dịch — thử lại sau. · Could not delete the transaction — retry later.');
}

export async function saveFinpocketBudget(categoryKey: string, monthlyLimit: number): Promise<void> {
  const resp = await authedFetch('/api/finpocket/budgets', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ categoryKey, monthlyLimit }),
  });
  await parseJsonOrThrow(resp, 'Không lưu được ngân sách — thử lại sau. · Could not save the budget — retry later.');
}

export async function saveFinpocketChecklist(itemId: string, done: boolean): Promise<void> {
  const resp = await authedFetch('/api/finpocket/checklist', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ itemId, done }),
  });
  await parseJsonOrThrow(resp, 'Không lưu được checklist — thử lại sau. · Could not save the checklist — retry later.');
}

/**
 * Moves the statistics baseline for FinPocket. Ledger rows are never
 * deleted; `since = null` clears the baseline back to all-time figures.
 */
export async function resetFinpocketStats(since: string | null): Promise<string | null> {
  const resp = await authedFetch('/api/finpocket/stats-reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ since }),
  });
  const json = (await parseJsonOrThrow(
    resp,
    'Không đặt lại được thống kê — thử lại sau. · Could not reset statistics — retry later.'
  )) as { data?: { statsSince?: string | null } };
  return typeof json.data?.statsSince === 'string' ? json.data.statsSince : null;
}
