import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  getCurrentHostname,
  isGoogleSignInDomainAuthorized,
  isShdayAppSubdomain,
} from './appOriginPolicy';
import type { AdminUserRecord, UserRole } from '../types/admin';
import type { ProLicense } from '../types/notes';

export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export interface GoogleUserProfile {
  /** Verified Google OIDC subject ID (providerData[0].uid, fallback to Firebase uid) */
  sub: string;
  /** Firebase Auth UID */
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
  isAdmin: boolean;
  signedInAt: number;
}

const EXTENSION_PROFILE_KEY = 'pinnote_sso_public_profile_v1';

// Strict Admin RBAC Allowlist (normalized lowercase emails + optional Google sub IDs)
const DEFAULT_ADMIN_EMAILS = ['tamsudev.com@gmail.com'];

function parseEnvList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

const ADMIN_EMAIL_ALLOWLIST = new Set<string>([
  ...DEFAULT_ADMIN_EMAILS,
  ...parseEnvList(import.meta.env.VITE_ADMIN_EMAILS as string | undefined),
]);

const ADMIN_SUB_ALLOWLIST = new Set<string>(
  parseEnvList(import.meta.env.VITE_ADMIN_SUBS as string | undefined)
);

// Initialize Firebase App once (singleton safe for Vite HMR/reloads)
const firebaseApp: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
// PRM-159 (mobile P0): explicit durable persistence chain so a mobile tab
// evicted/suspended during the Google account picker never drops the session.
// indexedDB first, browserLocal fallback for strict webviews/private modes.
const auth: Auth = (() => {
  try {
    // PRM-167 hotfix: initializeAuth REQUIRES popupRedirectResolver whenever
    // signInWithPopup/signInWithRedirect are used — omitting it (PRM-159)
    // made the SDK throw auth/argument-error on every sign-in attempt.
    // getAuth() fallback below supplies the resolver internally.
    return initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(firebaseApp);
  }
})();

const googleProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_OAUTH_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Strict in-memory OAuth access token cache (NEVER persisted to localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export function isAuthorizedAdminIdentity(
  email: string | null | undefined,
  sub: string | null | undefined,
  emailVerified: boolean
): boolean {
  const normalizedSub = (sub ?? '').trim().toLowerCase();
  if (normalizedSub && ADMIN_SUB_ALLOWLIST.has(normalizedSub)) {
    return true;
  }
  const normalizedEmail = (email ?? '').trim().toLowerCase();
  if (emailVerified && normalizedEmail && ADMIN_EMAIL_ALLOWLIST.has(normalizedEmail)) {
    return true;
  }
  return false;
}

function sanitizeAvatarUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function extractGoogleProfile(user: User): GoogleUserProfile {
  const googleProviderInfo = user.providerData.find((p) => p.providerId === 'google.com');
  const sub = googleProviderInfo?.uid || user.uid;
  const email = (googleProviderInfo?.email || user.email || '').trim();
  const name =
    (googleProviderInfo?.displayName || user.displayName || '').trim() ||
    email.split('@')[0] ||
    'Google User';
  const picture = sanitizeAvatarUrl(googleProviderInfo?.photoURL || user.photoURL);
  const emailVerified = Boolean(user.emailVerified);
  const isAdmin = isAuthorizedAdminIdentity(email, sub, emailVerified);

  return {
    sub,
    uid: user.uid,
    email,
    emailVerified,
    name,
    picture,
    isAdmin,
    signedInAt: Date.now(),
  };
}

/**
 * Resolves the authoritative runtime role from a verified Google profile + entitlements.
 * Admin privileges are ONLY granted when the authenticated Google profile matches
 * the configured Admin allowlist (email + emailVerified, or Google sub ID).
 */
export function resolveAuthenticatedUserRole(
  profile: GoogleUserProfile,
  adminUsers: AdminUserRecord[],
  localLicense: ProLicense
): UserRole {
  if (profile.isAdmin) {
    return 'admin';
  }

  const normalizedSub = profile.sub.trim().toLowerCase();
  const normalizedEmail = profile.email.trim().toLowerCase();

  const directoryMatch =
    adminUsers.find((u) => u.googleSub && u.googleSub.trim().toLowerCase() === normalizedSub) ??
    adminUsers.find((u) => u.email.trim().toLowerCase() === normalizedEmail);

  if (directoryMatch) {
    if (
      directoryMatch.status === 'Locked' ||
      directoryMatch.entitlementStatus === 'revoked' ||
      directoryMatch.entitlementStatus === 'rejected' ||
      directoryMatch.entitlementStatus === 'expired' ||
      directoryMatch.entitlementStatus === 'pending'
    ) {
      return 'free';
    }
    if (directoryMatch.planTier === 'Lifetime') return 'lifetime';
    if (
      directoryMatch.planTier === 'Pro Monthly' ||
      directoryMatch.planTier === 'Pro Yearly'
    ) {
      return 'pro';
    }
    return 'free';
  }

  if (
    localLicense.active &&
    (!localLicense.googleSub || localLicense.googleSub.trim().toLowerCase() === normalizedSub) &&
    (!localLicense.status || localLicense.status === 'active')
  ) {
    if (localLicense.plan.toLowerCase().includes('lifetime')) return 'lifetime';
    return 'pro';
  }

  return 'free';
}

interface ChromeStorageArea {
  set: (items: Record<string, unknown>, callback?: () => void) => void;
  remove: (keys: string[], callback?: () => void) => void;
}

function getChromeLocalStorage(): ChromeStorageArea | null {
  try {
    const g = globalThis as unknown as {
      chrome?: { storage?: { local?: ChromeStorageArea } };
    };
    return g.chrome?.storage?.local ?? null;
  } catch {
    return null;
  }
}

/**
 * Syncs ONLY non-sensitive public profile metadata (never OAuth tokens) to chrome.storage.local
 * when running inside the Manifest V3 Chrome Extension so popup & tab views stay aligned.
 */
// CLS hotfix: Firebase restores the session from IndexedDB asynchronously,
// so the first paint always rendered the guest header and then jumped to the
// signed-in one. We mirror the last *Firebase-verified* public identity
// (no email, no token) so the header chrome paints the real account
// immediately. Display-only: auth, role and sync logic never read this.
const PROFILE_HINT_KEY = 'pinnote_sso_profile_hint_v1';

export interface GoogleProfileHint {
  sub: string;
  name: string;
  picture: string;
}

function persistProfileHint(profile: GoogleUserProfile | null): void {
  try {
    if (profile) {
      const hint: GoogleProfileHint = { sub: profile.sub, name: profile.name, picture: profile.picture };
      window.localStorage.setItem(PROFILE_HINT_KEY, JSON.stringify(hint));
    } else {
      window.localStorage.removeItem(PROFILE_HINT_KEY);
    }
  } catch {
    // Storage blocked (private mode): the header simply resolves after auth.
  }
}

export function readProfileHint(): GoogleProfileHint | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_HINT_KEY);
    if (!raw) return null;
    const hint = JSON.parse(raw) as Partial<GoogleProfileHint>;
    if (!hint || typeof hint.sub !== 'string' || !hint.sub || typeof hint.name !== 'string' || !hint.name) {
      return null;
    }
    return { sub: hint.sub, name: hint.name, picture: sanitizeAvatarUrl(typeof hint.picture === 'string' ? hint.picture : '') };
  } catch {
    return null;
  }
}

function syncExtensionPublicProfile(profile: GoogleUserProfile | null): void {
  persistProfileHint(profile);
  const chromeLocal = getChromeLocalStorage();
  if (!chromeLocal) return;
  try {
    if (profile) {
      chromeLocal.set({
        [EXTENSION_PROFILE_KEY]: {
          sub: profile.sub,
          email: profile.email,
          name: profile.name,
          picture: profile.picture,
          isAdmin: profile.isAdmin,
        },
      });
    } else {
      chromeLocal.remove([EXTENSION_PROFILE_KEY]);
    }
  } catch {
    // Ignore restricted extension storage errors
  }
}

/**
 * In-app webviews (Facebook/Instagram/Line/Zalo/WeChat/TikTok, Android WebView)
 * block Firebase popups and partition auth cookies, so neither popup nor
 * redirect sign-in can complete there. We fail fast with clear guidance to
 * open the page in the system browser instead of a half-broken flow.
 */
export function isInAppBrowser(userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  if (!userAgent) return false;
  return (
    /micromessenger|fban|fbav|instagram|line\/|tiktok|musical_ly|linkedin|snapchat|zalo/i.test(userAgent) ||
    /; wv\)/.test(userAgent) ||
    /\bwv\b/.test(userAgent)
  );
}

/**
 * Mobile Safari (incl. iPadOS desktop-UA + touch) and iOS Chrome detection.
 * Retained for diagnostics/back-compat only: PRM-159 stopped forcing the
 * cross-origin redirect flow for this family (see signInWithGoogleSSO) because
 * Safari ITP / Chrome storage partitioning makes the cross-origin
 * (*.firebaseapp.com) redirect credential unreadable from shday.app, which
 * stranded mobile users in a permanent logged-out loop.
 */
export function isMobileSafariFamily(userAgent: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  if (!userAgent) return false;
  const isIosDevice = /iphone|ipad|ipod/i.test(userAgent);
  const isIpadOsDesktopUa =
    /macintosh/i.test(userAgent) &&
    typeof navigator !== 'undefined' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  return (isIosDevice || isIpadOsDesktopUa) && /applewebkit|safari|crios|fxios/i.test(userAgent);
}

/** @deprecated PRM-159: popup-first is now attempted on every browser; redirect is fallback-only. */
export function shouldUseRedirectSignIn(): boolean {
  return isMobileSafariFamily() && !isInAppBrowser();
}

// PRM-159: short-lived same-origin marker set right before a redirect login so
// the callback return path can (a) surface real redirect errors instead of
// swallowing them and (b) defer the logged-out emission until the redirect
// result has settled — no premature "chưa đăng nhập" flash / authResolved race.
const REDIRECT_PENDING_KEY = 'pinnote_sso_redirect_pending';
const REDIRECT_PENDING_TTL_MS = 2 * 60_000;

function markRedirectSignInPending(): void {
  try {
    sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
  } catch {
    // Restricted storage contexts: settlement still runs, just without deferral.
  }
}

export function hasRecentRedirectSignInPending(nowMs: number = Date.now()): boolean {
  try {
    const raw = sessionStorage.getItem(REDIRECT_PENDING_KEY);
    if (!raw) return false;
    const at = Number(raw);
    if (!Number.isFinite(at) || at > nowMs || nowMs - at > REDIRECT_PENDING_TTL_MS) {
      sessionStorage.removeItem(REDIRECT_PENDING_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function clearRedirectSignInPending(): void {
  try {
    sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {
    // Ignore restricted storage contexts.
  }
}

let redirectSettlement: Promise<void> | null = null;

/**
 * Settles a possible redirect sign-in exactly once per page load: waits for
 * auth state readiness, then consumes getRedirectResult. Errors are surfaced
 * via onAuthError ONLY when a redirect login was actually pending (normal
 * popup/session loads have no pending marker and stay quiet).
 */
function settleRedirectResult(
  onProfileChange: (profile: GoogleUserProfile | null) => void,
  onAuthError?: (error: unknown) => void
): Promise<void> {
  if (redirectSettlement) return redirectSettlement;
  redirectSettlement = (async () => {
    try {
      await auth.authStateReady();
      const result = await getRedirectResult(auth);
      if (!result) return;
      cachedAccessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken ?? null;
      const profile = extractGoogleProfile(result.user);
      syncExtensionPublicProfile(profile);
      onProfileChange(profile);
    } catch (error) {
      if (hasRecentRedirectSignInPending()) {
        onAuthError?.(error);
      }
    } finally {
      clearRedirectSignInPending();
    }
  })();
  return redirectSettlement;
}

// Phương án A: Firebase là SSO chuẩn của shday.app. Sau khi đăng nhập, đổi Firebase
// ID token lấy cookie phiên của Worker `stillhere` (/orange, /orangev2, /orangev3,
// mini-app) để không phải đăng nhập OAuth lần hai. Im lặng, không chặn UI, mỗi
// uid chỉ đổi một lần trong một tab (sessionStorage); chỉ chạy trên https://shday.app.
// Option A: Firebase is the shared SSO. Mint the stillhere session cookie from the ID token.
const SHDAY_SESSION_SYNC_KEY = 'pinnote_shday_session_synced';

function syncShdaySession(user: User): void {
  try {
    if (typeof window === 'undefined' || window.location.hostname !== 'shday.app') return;
    if (window.sessionStorage.getItem(SHDAY_SESSION_SYNC_KEY) === user.uid) return;
    void user
      .getIdToken()
      .then((idToken) =>
        fetch('/api/auth/firebase/exchange', {
          method: 'POST',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Authorization: `Bearer ${idToken}` },
        })
      )
      .then((res) => {
        if (res.ok) window.sessionStorage.setItem(SHDAY_SESSION_SYNC_KEY, user.uid);
      })
      .catch(() => {});
  } catch {
    // Best-effort: login must never depend on the ecosystem session sync.
  }
}

/** Đăng xuất PinNote → xoá luôn phiên stillhere đã đổi (chỉ khi tab này từng đổi). */
function clearShdaySession(): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage.getItem(SHDAY_SESSION_SYNC_KEY)) return;
    window.sessionStorage.removeItem(SHDAY_SESSION_SYNC_KEY);
    void fetch('/api/auth/logout', { method: 'POST', cache: 'no-store', credentials: 'same-origin' }).catch(() => {});
  } catch {
    // Best-effort.
  }
}

export function subscribeGoogleAuth(
  onProfileChange: (profile: GoogleUserProfile | null) => void,
  onAuthError?: (error: unknown) => void
): () => void {
  const settlement = settleRedirectResult(onProfileChange, onAuthError);
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      const profile = extractGoogleProfile(user);
      syncExtensionPublicProfile(profile);
      syncShdaySession(user);
      onProfileChange(profile);
      return;
    }
    if (!isSigningIn) {
      cachedAccessToken = null;
    }
    // PRM-159 race fix: right after a redirect return, onAuthStateChanged can
    // fire null BEFORE getRedirectResult settles. Defer the logged-out
    // emission until settlement, then re-check the live user — the UI never
    // locks into a false logged-out state (and never flashes it).
    if (hasRecentRedirectSignInPending()) {
      void settlement.then(() => {
        if (!auth.currentUser) {
          syncExtensionPublicProfile(null);
          onProfileChange(null);
        }
      });
      return;
    }
    syncExtensionPublicProfile(null);
    clearShdaySession();
    onProfileChange(null);
  });
}

type AuthErrorLocale = 'vi' | 'en';

// PRM-159: exactly ONE language per message (vi default when caller passes
// 'vi'), resolved at call time — never a stacked `${vi} · ${en}` string.
const AUTH_ERROR_COPY: Record<string, { vi: string; en: string }> = {
  'auth/popup-closed-by-user': {
    vi: 'Bạn đã hủy đăng nhập Google. Hãy tiếp tục dùng PinNote với tư cách khách hoặc đăng nhập lại bất cứ lúc nào.',
    en: 'Google sign-in was cancelled. You can continue using PinNote as a guest or try again anytime.',
  },
  'auth/cancelled-popup-request': {
    vi: 'Bạn đã hủy đăng nhập Google. Hãy tiếp tục dùng PinNote với tư cách khách hoặc đăng nhập lại bất cứ lúc nào.',
    en: 'Google sign-in was cancelled. You can continue using PinNote as a guest or try again anytime.',
  },
  'auth/popup-blocked': {
    vi: 'Trình duyệt đã chặn cửa sổ đăng nhập Google. Hãy cho phép cửa sổ bật lên với trang này, hoặc mở PinNote trong Safari/Chrome rồi thử lại.',
    en: 'Your browser blocked the Google sign-in popup and the redirect fallback could not start. Allow popups for this site, or open PinNote in Safari/Chrome and try again.',
  },
  'auth/in-app-browser': {
    vi: 'Trình duyệt tích hợp này chặn đăng nhập Google. Hãy mở trang này trong Safari hoặc Chrome (menu ⋯ → “Mở trong trình duyệt”) và đăng nhập tại đó — ghi chú của bạn vẫn dùng được với tư cách khách tại đây.',
    en: 'This in-app browser blocks Google Sign-In. Open this page in Safari or Chrome (⋯ menu → “Open in browser”) and sign in there — your notes remain available as a guest here.',
  },
  'auth/operation-not-supported-in-this-environment': {
    vi: 'Trình duyệt tích hợp này chặn đăng nhập Google. Hãy mở trang này trong Safari hoặc Chrome (menu ⋯ → “Mở trong trình duyệt”) và đăng nhập tại đó — ghi chú của bạn vẫn dùng được với tư cách khách tại đây.',
    en: 'This in-app browser blocks Google Sign-In. Open this page in Safari or Chrome (⋯ menu → “Open in browser”) and sign in there — your notes remain available as a guest here.',
  },
  'auth/web-storage-unsupported': {
    vi: 'Trình duyệt đang chặn lưu trữ (chế độ riêng tư hoặc cài đặt cookie). Hãy cho phép cookie/dữ liệu trang với shday.app rồi đăng nhập lại.',
    en: 'Browser storage is blocked (private mode or cookie settings). Allow cookies/site data for shday.app, then try sign-in again.',
  },
  'auth/user-disabled': {
    vi: 'Tài khoản Google này đã bị vô hiệu hóa với PinNote. Hãy liên hệ quản trị viên hoặc dùng tài khoản Google khác.',
    en: 'This Google account has been disabled for PinNote. Contact the administrator or use a different Google account.',
  },
  'auth/network-request-failed': {
    vi: 'Lỗi mạng khi kết nối đăng nhập Google. Ghi chú cục bộ của bạn vẫn truy cập được 100% khi ngoại tuyến.',
    en: 'Network error while contacting Google Sign-In. Your local notes remain 100% accessible offline.',
  },
  'auth/account-exists-with-different-credential': {
    vi: 'Email này đã có tài khoản dưới phương thức đăng nhập khác. Hãy đăng nhập bằng phương thức đó cho cùng email.',
    en: 'An account already exists with this email under a different sign-in provider.',
  },
  'auth/missing-initial-state': {
    vi: 'Phiên đăng nhập vừa rồi không hoàn tất được trên trình duyệt này. Hãy thử đăng nhập lại; nếu vẫn lỗi, hãy mở PinNote trong Safari/Chrome cập nhật nhất.',
    en: 'The previous sign-in attempt could not finish in this browser. Please try again; if it keeps failing, open PinNote in an up-to-date Safari or Chrome.',
  },
};

export function mapGoogleAuthError(error: unknown, locale: AuthErrorLocale = 'en'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  // PRM-167: never swallow the Firebase error code silently — log it (no
  // tokens/PII: Firebase auth errors carry only code/message) so the next
  // regression is diagnosable from the console instead of a generic blob.
  console.error('[PinNote SSO]', code || 'unknown', error);

  if (code === 'auth/unauthorized-domain') {
    // *.shday.app and the configured Cloudflare Pages host pass the app-level
    // guard; if Firebase still rejects one, that host is not yet in Firebase
    // Auth's server-side allowlist (authorizedDomains) — see techblog1.
    const host = getCurrentHostname();
    return locale === 'vi'
      ? `Đăng nhập Google chưa được bật cho tên miền ${host} trong Firebase (Authorized domains). Hãy đăng nhập trên https://shday.app, hoặc thêm ${host} vào Firebase Console → Authentication → Settings → Authorized domains.`
      : `Google Sign-In is not yet enabled for ${host} in Firebase (Authorized domains). Sign in on https://shday.app, or add ${host} in Firebase Console → Authentication → Settings → Authorized domains.`;
  }

  const pair = AUTH_ERROR_COPY[code];
  if (pair) return pair.en;
  // PRM-167: surface the technical code in the default branch, e.g.
  // "(auth/argument-error)", so unknown Firebase failures stay diagnosable.
  const codeSuffix = code ? ` (${code})` : '';
  return locale === 'vi'
    ? `Chưa hoàn tất được đăng nhập Google lúc này. Hãy thử lại hoặc tiếp tục với chế độ khách.${codeSuffix}`
    : `Could not complete Google Sign-In right now. Please try again or continue in Guest mode.${codeSuffix}`;
}

export interface GoogleSignInResult {
  /** Null only when `redirectInitiated` is true (page is navigating to Google). */
  profile: GoogleUserProfile | null;
  hasAccessToken: boolean;
  redirectInitiated: boolean;
}

function authCodedError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

async function startRedirectSignIn(): Promise<GoogleSignInResult> {
  // PRM-159: mark BEFORE navigating away so the return settlement can defer
  // the logged-out emission and surface real redirect errors (2-min TTL).
  markRedirectSignInPending();
  await signInWithRedirect(auth, googleProvider);
  return { profile: null, hasAccessToken: false, redirectInitiated: true };
}

export async function signInWithGoogleSSO(): Promise<GoogleSignInResult> {
  try {
    isSigningIn = true;
    // App-level domain guard (CLS-neutral: reuses the existing auth-error /
    // toast path, renders nothing new). Configured hosts, localhost dev,
    // chrome-extension:// pages, and any https *.shday.app subdomain pass;
    // foreign preview hosts fail fast instead of firing a doomed Firebase
    // popup that would surface the same unauthorized-domain error.
    if (!isGoogleSignInDomainAuthorized()) {
      throw authCodedError('auth/unauthorized-domain');
    }
    // In-app webviews (FB/IG/Line/…) can complete neither popup nor redirect
    // flows — guide the user to the system browser instead of failing obscurely.
    if (isInAppBrowser()) {
      throw authCodedError('auth/in-app-browser');
    }
    // PRM-159 popup-first on EVERY browser (incl. mobile Safari / iOS Chrome):
    // authDomain is cross-origin (*.firebaseapp.com), so forcing the redirect
    // flow there writes the pending credential into partitioned storage that
    // shday.app cannot read on return (getRedirectResult → null, permanent
    // logged-out loop). A popup started synchronously inside the tap gesture
    // (no await before this call — domain/in-app checks above are sync) works
    // on modern mobile browsers via window.opener.postMessage. Redirect is
    // now fallback-only, below, when the popup is genuinely blocked.
    let result;
    try {
      result = await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : '';
      // Popup blocked / unsupported here → automatic redirect fallback.
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        return await startRedirectSignIn();
      }
      throw error;
    }
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    const profile = extractGoogleProfile(result.user);
    syncExtensionPublicProfile(profile);
    return {
      profile,
      hasAccessToken: Boolean(cachedAccessToken),
      redirectInitiated: false,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleSSO(): Promise<void> {
  cachedAccessToken = null;
  syncExtensionPublicProfile(null);
  await signOut(auth);
}

export function getInMemoryAccessToken(): string | null {
  return cachedAccessToken;
}

/**
 * Retrieves the verified Firebase Auth ID token for the currently signed-in Google SSO user.
 * Used as a short-lived Bearer token on authenticated /api/v1/* management routes.
 */
export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const current = auth.currentUser;
    if (!current) return null;
    return await current.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/** Alias kept so callers never drift onto an undefined helper name again. */
export const getGoogleAuthIdToken = getFirebaseIdToken;
