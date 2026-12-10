import { getFirebaseIdToken } from './googleAuth';
import type { PolarPlanId } from './polarConfig';

export interface VietQrPublicConfig {
  configured: boolean;
  bankBin: string;
  accountNumber: string;
  accountName: string;
}

export interface PolarStatusResponse {
  enabled: boolean;
  env: 'sandbox' | 'production';
  products: Record<PolarPlanId, boolean>;
  missing: string[];
  /** Direct Polar checkout-link URLs per plan (fallback when session checkout is unavailable). */
  checkoutLinks?: Partial<Record<PolarPlanId, string>>;
  /** Public VietQR receiver config (no secrets) served alongside Polar readiness. */
  vietqr?: VietQrPublicConfig;
}

const POLAR_STATUS_FALLBACK: PolarStatusResponse = {
  enabled: false,
  env: 'sandbox',
  products: { monthly: false, yearly: false, 'pack-3': false, student: false, lifetime: false, 'daily-limit': false, 'petclub-half-year': false, 'petclub-full-year': false },
  missing: ['POLAR_ACCESS_TOKEN'],
  vietqr: { configured: false, bankBin: '', accountNumber: '', accountName: '' },
};

/**
 * Reads Polar readiness from the backend. On static hosting (no backend)
 * this fails quietly and reports "not configured" — the QR flow stays the
 * default and the card option shows its pending state instead of erroring.
 */
export async function fetchPolarStatus(): Promise<PolarStatusResponse> {
  if (typeof window === 'undefined' || window.location.protocol === 'chrome-extension:') {
    return POLAR_STATUS_FALLBACK;
  }
  try {
    const resp = await fetch('/api/v1/payments/polar/status', { credentials: 'omit' });
    if (!resp.ok) return POLAR_STATUS_FALLBACK;
    const json = (await resp.json()) as { ok?: boolean; data?: PolarStatusResponse };
    return json.ok && json.data ? json.data : POLAR_STATUS_FALLBACK;
  } catch {
    return POLAR_STATUS_FALLBACK;
  }
}

/**
 * Creates a Polar checkout session for the signed-in user and returns its
 * hosted URL. Throws a bilingual (VI · EN) Error with a user-facing message
 * on any failure; callers should toast `error.message`.
 */
export async function createPolarCheckout(planId: PolarPlanId): Promise<{ checkoutId: string; url: string }> {
  const token = await getFirebaseIdToken();
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google trước khi thanh toán bằng thẻ. · Please sign in with Google before paying by card.');
  }
  let resp: Response;
  try {
    resp = await fetch('/api/v1/payments/polar/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ planId }),
    });
  } catch {
    throw new Error('Không kết nối được máy chủ thanh toán — thử lại sau hoặc dùng QR. · Could not reach the payment server — retry later or use QR.');
  }
  const json = (await resp.json().catch(() => null)) as {
    ok?: boolean;
    data?: { checkoutId?: string; url?: string };
    error?: { message?: string };
  } | null;
  const url = json?.data?.url;
  const checkoutId = json?.data?.checkoutId;
  if (!resp.ok || !json?.ok || !url || !checkoutId) {
    throw new Error(
      json?.error?.message ||
        'Không tạo được phiên thanh toán Polar — thử lại sau hoặc dùng QR. · Could not create a Polar checkout — retry later or use QR.'
    );
  }
  return { checkoutId, url };
}
