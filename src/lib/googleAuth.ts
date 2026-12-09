import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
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
const auth: Auth = getAuth(firebaseApp);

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
function syncExtensionPublicProfile(profile: GoogleUserProfile | null): void {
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

export function subscribeGoogleAuth(
  onProfileChange: (profile: GoogleUserProfile | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      const profile = extractGoogleProfile(user);
      syncExtensionPublicProfile(profile);
      onProfileChange(profile);
    } else {
      if (!isSigningIn) {
        cachedAccessToken = null;
      }
      syncExtensionPublicProfile(null);
      onProfileChange(null);
    }
  });
}

export function mapGoogleAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled. You can continue using PinNote as a guest or try again anytime.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Your local notes remain 100% accessible offline.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not authorized yet for Google Sign-In. Try from the primary app URL.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email under a different sign-in provider.';
    default:
      return 'Could not complete Google Sign-In right now. Please try again or continue in Guest mode.';
  }
}

export async function signInWithGoogleSSO(): Promise<{
  profile: GoogleUserProfile;
  hasAccessToken: boolean;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    const profile = extractGoogleProfile(result.user);
    syncExtensionPublicProfile(profile);
    return {
      profile,
      hasAccessToken: Boolean(cachedAccessToken),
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
