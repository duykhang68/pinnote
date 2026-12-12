/**
 * PRM-247: Student/Educator academic verification — no third-party verifier.
 *
 * Trust chain (shared by the browser and the Cloudflare Worker):
 *   1. The identity comes from Google SSO only (Firebase `google.com`
 *      provider). Email/password or anonymous Firebase accounts are refused,
 *      so nobody can type an arbitrary `*.edu` address.
 *   2. Google must report the email as verified (inbox ownership proven to
 *      Google when the account was created / linked).
 *   3. The domain must be a real academic registry suffix: `.edu` (US,
 *      EDUCAUSE-restricted) or `.edu.vn` (VNNIC-restricted to education
 *      bodies), with a proper institution label in front — lookalikes such
 *      as `edu.vn.example.com`, `example-edu.com`, a bare `edu.vn`,
 *      trailing dots, unicode homoglyphs or multiple `@` are rejected.
 *   4. The Worker binds the verified academic email to exactly one Google
 *      account (D1 `academic_verifications`, unique on verified email) and
 *      re-checks that binding again when the Polar webhook pays.
 *
 * The browser copy of this check is only UX — the Worker is the authority.
 */

export type BilingualCopy = { vi: string; en: string };

export type AcademicRejectCode =
  | 'EMAIL_MISSING'
  | 'EMAIL_MALFORMED'
  | 'NOT_ACADEMIC_DOMAIN'
  | 'NOT_GOOGLE_ACCOUNT'
  | 'EMAIL_UNVERIFIED'
  | 'EMAIL_ALREADY_BOUND';

export type AcademicDomainResult =
  | { ok: true; email: string; domain: string; suffix: '.edu' | '.edu.vn' }
  | { ok: false; code: 'EMAIL_MISSING' | 'EMAIL_MALFORMED' | 'NOT_ACADEMIC_DOMAIN'; email: string; domain: string };

const ACADEMIC_SUFFIXES = ['.edu.vn', '.edu'] as const;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const LOCAL_PART = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/;

/** Pure domain check: strict ASCII syntax + academic registry suffix. */
export function classifyAcademicEmail(raw: string | null | undefined): AcademicDomainResult {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email) return { ok: false, code: 'EMAIL_MISSING', email: '', domain: '' };
  const parts = email.split('@');
  if (parts.length !== 2) return { ok: false, code: 'EMAIL_MALFORMED', email, domain: parts.pop() ?? '' };
  const [local, domain] = parts;
  if (!LOCAL_PART.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return { ok: false, code: 'EMAIL_MALFORMED', email, domain };
  }
  // ASCII-only domain: rejects unicode homoglyphs (Cyrillic "е" in ".еdu"),
  // trailing dots, empty labels and anything that is not a hostname.
  if (domain.length > 253 || !/^[a-z0-9.-]+$/.test(domain)) return { ok: false, code: 'EMAIL_MALFORMED', email, domain };
  const labels = domain.split('.');
  if (labels.some((label) => !DOMAIN_LABEL.test(label))) return { ok: false, code: 'EMAIL_MALFORMED', email, domain };
  for (const suffix of ACADEMIC_SUFFIXES) {
    if (!domain.endsWith(suffix)) continue;
    const institution = domain.slice(0, -suffix.length);
    // Needs an institution label in front: a bare `edu.vn` never matches
    // `.edu.vn` (no leading dot) and labels were validated above.
    if (!institution) break;
    return { ok: true, email, domain, suffix };
  }
  return { ok: false, code: 'NOT_ACADEMIC_DOMAIN', email, domain };
}

export interface AcademicIdentityInput {
  email: string | null | undefined;
  emailVerified: boolean;
  /** Firebase sign-in provider of the identity; only `google.com` qualifies. */
  provider: string | null | undefined;
}

export type AcademicIdentityResult =
  | { ok: true; email: string; domain: string }
  | { ok: false; code: AcademicRejectCode; domain: string };

/** Identity-level check (no D1): provider → verified flag → domain. */
export function evaluateAcademicIdentity(input: AcademicIdentityInput): AcademicIdentityResult {
  const domainResult = classifyAcademicEmail(input.email);
  if (input.provider !== 'google.com') return { ok: false, code: 'NOT_GOOGLE_ACCOUNT', domain: domainResult.domain };
  if (!input.emailVerified) return { ok: false, code: 'EMAIL_UNVERIFIED', domain: domainResult.domain };
  if (!domainResult.ok) return { ok: false, code: domainResult.code, domain: domainResult.domain };
  return { ok: true, email: domainResult.email, domain: domainResult.domain };
}

/** UX-only pre-check in the browser (Google SSO profiles are verified). */
export function isAcademicEmail(email: string | null | undefined): boolean {
  return classifyAcademicEmail(email).ok;
}

/** Single-locale rejection copy per reason (picked by the active locale). */
export const ACADEMIC_REJECT_COPY: Record<AcademicRejectCode, { title: BilingualCopy; body: BilingualCopy }> = {
  EMAIL_MISSING: {
    title: { vi: 'Cần email học thuật cho gói Học sinh', en: 'Academic email required for Student' },
    body: {
      vi: 'Tài khoản Google hiện tại không có địa chỉ email. Hãy đăng nhập bằng tài khoản trường cấp (*.edu / *.edu.vn), hoặc chọn gói khác.',
      en: 'Your current Google account has no email address. Sign in with your school account (*.edu / *.edu.vn), or pick another plan.',
    },
  },
  EMAIL_MALFORMED: {
    title: { vi: 'Email không hợp lệ cho gói Học sinh', en: 'Email not accepted for Student' },
    body: {
      vi: 'Địa chỉ email của tài khoản này có định dạng bất thường (ký tự lạ, dấu chấm cuối hoặc ký tự Unicode giả mạo) nên không thể xác minh là email trường học.',
      en: 'This account’s email has an unusual format (odd characters, a trailing dot, or look-alike Unicode letters), so it cannot be verified as a school email.',
    },
  },
  NOT_ACADEMIC_DOMAIN: {
    title: { vi: 'Cần email học thuật cho gói Học sinh', en: 'Academic email required for Student' },
    body: {
      vi: 'Tài khoản Google hiện tại không thuộc miền *.edu / *.edu.vn. Hãy đăng xuất và dùng tài khoản trường cấp, hoặc chọn gói khác.',
      en: 'Your current Google account is not on a *.edu / *.edu.vn domain. Sign out and use your school account, or pick another plan.',
    },
  },
  NOT_GOOGLE_ACCOUNT: {
    title: { vi: 'Chỉ chấp nhận đăng nhập Google', en: 'Google sign-in required for Student' },
    body: {
      vi: 'Ưu đãi Học sinh chỉ xác minh qua đăng nhập Google SSO. Tài khoản tạo bằng email/mật khẩu hoặc ẩn danh không được chấp nhận.',
      en: 'The Student discount is verified through Google SSO only. Accounts created with email/password or anonymously are not accepted.',
    },
  },
  EMAIL_UNVERIFIED: {
    title: { vi: 'Email trường chưa được Google xác minh', en: 'School email not verified by Google' },
    body: {
      vi: 'Google chưa xác nhận bạn sở hữu hộp thư này. Hãy xác minh email trong tài khoản Google rồi thử lại, hoặc chọn gói khác.',
      en: 'Google has not confirmed you own this inbox. Verify the email in your Google account and try again, or pick another plan.',
    },
  },
  EMAIL_ALREADY_BOUND: {
    title: { vi: 'Email học thuật đã được dùng', en: 'Academic email already in use' },
    body: {
      vi: 'Email trường này đã gắn với một tài khoản PinNote khác. Mỗi email học thuật chỉ mở được ưu đãi Học sinh cho đúng một tài khoản Google.',
      en: 'This school email is already bound to another PinNote account. Each academic email unlocks the Student discount for exactly one Google account.',
    },
  },
};

export function isAcademicRejectCode(value: unknown): value is AcademicRejectCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ACADEMIC_REJECT_COPY, value);
}
