import { getFirebaseIdToken } from './googleAuth';
import { isAcademicRejectCode, type AcademicRejectCode } from './academicEligibility';

/**
 * PRM-247: asks the Worker to verify + bind the signed-in Google account for
 * the Student/Educator plan (`POST /api/v1/academic/verify`). The Worker is
 * the authority; this only renders its verdict.
 */
export type AcademicVerifyResult =
  | { status: 'verified'; email: string; domain: string; verifiedAt: string; method: string; expiresAt: string | null }
  | { status: 'rejected'; code: AcademicRejectCode; domain: string; title: string; message: string }
  | { status: 'error'; message: string };

/** `adminTest` (PRM-248) asks to open the one-shot 30-min admin test window; ignored for non-admins. */
export async function verifyAcademicAccount(lang: 'vi' | 'en', opts: { adminTest?: boolean } = {}): Promise<AcademicVerifyResult> {
  const unreachable = lang === 'en'
    ? 'Could not reach the verification server — try again in a moment.'
    : 'Không kết nối được máy chủ xác minh — thử lại sau giây lát.';
  const token = await getFirebaseIdToken().catch(() => null);
  if (!token) {
    return { status: 'error', message: lang === 'en' ? 'Sign in with Google to verify your school email.' : 'Đăng nhập Google để xác minh email trường.' };
  }
  try {
    const resp = await fetch('/api/v1/academic/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Accept-Language': lang, 'Content-Type': 'application/json' },
      body: JSON.stringify(opts.adminTest ? { test: true } : {}),
    });
    const body = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      data?: { status?: string; email?: string; domain?: string; verifiedAt?: string; method?: string; expiresAt?: string | null };
      error?: { code?: string; title?: string; message?: string };
    } | null;
    if (resp.ok && body?.ok && body.data?.status === 'verified') {
      return {
        status: 'verified',
        email: String(body.data.email || ''),
        domain: String(body.data.domain || ''),
        verifiedAt: String(body.data.verifiedAt || ''),
        method: String(body.data.method || 'google_sso_domain'),
        expiresAt: body.data.expiresAt ? String(body.data.expiresAt) : null,
      };
    }
    const code = body?.error?.code;
    if (resp.status === 403 && isAcademicRejectCode(code)) {
      return {
        status: 'rejected',
        code,
        domain: String(body?.data?.domain || ''),
        title: String(body?.error?.title || ''),
        message: String(body?.error?.message || ''),
      };
    }
    return { status: 'error', message: body?.error?.message || unreachable };
  } catch {
    return { status: 'error', message: unreachable };
  }
}
