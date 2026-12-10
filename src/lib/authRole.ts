import { getFirebaseIdToken } from './googleAuth';

/**
 * Global silent role hydration (AuthRole store).
 *
 * Bootstrap once when Google SSO profile resolves (login or app mount with an
 * existing session): read the sessionStorage cache for this user instantly,
 * then silently revalidate against GET /api/auth/me in the background
 * (stale-while-revalidate). Navigating to role-gated views never shows a
 * blocking permission-check section again — the verdict is already in state.
 *
 * Server enforcement is unchanged: every protected API route still verifies
 * the signed token itself and returns 401/403 independent of this store.
 * The cache is cleared immediately on logout (profile -> null) and whenever
 * the server explicitly answers 401/403 during revalidation.
 */

export type HydratedRole = 'admin' | 'pro' | 'free' | 'guest';

export interface RoleHydrationState {
  status: 'pending' | 'ready' | 'anonymous';
  role: HydratedRole;
  isAdmin: boolean;
  isPro: boolean;
  zones: string[];
  userSub: string | null;
  verifiedAt: number | null;
  /** Server D1 entitlement (PRM-153); null until the server has answered. */
  entitlement: ServerEntitlement | null;
}

export interface ServerPetPass {
  active: boolean;
  planId: string | null;
  expiresAt: string | null;
}

export interface ServerEntitlement {
  isPro: boolean;
  planId: string | null;
  planTier: string | null;
  source: 'admin' | 'polar' | 'trial' | 'free';
  expiresAt: string | null;
  /** Pet Club VIP pass resolved from D1 (PRM-154); absent on older payloads. */
  petPass?: ServerPetPass | null;
}

export interface ServerRolePayload {
  authenticated: true;
  user: { id: string; email: string; name: string };
  role: 'admin' | 'pro' | 'free';
  entitlement?: ServerEntitlement;
  permissions: { isAdmin: boolean; isPro: boolean; zones: string[] };
  verifiedAt: number;
}

export const ANONYMOUS_ROLE_STATE: RoleHydrationState = {
  status: 'anonymous',
  role: 'guest',
  isAdmin: false,
  isPro: false,
  zones: [],
  userSub: null,
  verifiedAt: null,
  entitlement: null,
};

export const PENDING_ROLE_STATE: RoleHydrationState = {
  status: 'pending',
  role: 'guest',
  isAdmin: false,
  isPro: false,
  zones: [],
  userSub: null,
  verifiedAt: null,
  entitlement: null,
};

const CACHE_PREFIX = 'pinnote_role_hydration_v1:';
const CACHE_TTL_MS = 10 * 60_000;

interface CachedRoleEntry {
  exp: number;
  payload: ServerRolePayload;
}

export function roleStateFromPayload(sub: string, payload: ServerRolePayload): RoleHydrationState {
  return {
    status: 'ready',
    role: payload.role,
    isAdmin: Boolean(payload.permissions?.isAdmin),
    isPro: Boolean(payload.permissions?.isPro),
    zones: Array.isArray(payload.permissions?.zones) ? [...payload.permissions.zones] : [],
    userSub: sub,
    verifiedAt: payload.verifiedAt ?? null,
    entitlement: payload.entitlement ?? null,
  };
}

export function readCachedRole(sub: string): RoleHydrationState | null {
  try {
    const raw = window.sessionStorage.getItem(`${CACHE_PREFIX}${sub}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedRoleEntry;
    if (!entry?.payload || typeof entry.exp !== 'number' || entry.exp <= Date.now()) return null;
    if (entry.payload.user?.id && entry.payload.user.id !== sub) return null;
    return roleStateFromPayload(sub, entry.payload);
  } catch {
    return null;
  }
}

export function writeCachedRole(sub: string, payload: ServerRolePayload): void {
  try {
    const entry: CachedRoleEntry = { exp: Date.now() + CACHE_TTL_MS, payload };
    window.sessionStorage.setItem(`${CACHE_PREFIX}${sub}`, JSON.stringify(entry));
  } catch {
    // Ignore restricted storage contexts — in-memory state still applies.
  }
}

export function clearCachedRoles(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.sessionStorage.removeItem(key);
  } catch {
    // Ignore restricted storage contexts.
  }
}

export type ServerRoleResult =
  | { kind: 'ok'; payload: ServerRolePayload }
  | { kind: 'denied' }
  | { kind: 'unavailable' };

export async function fetchServerRole(): Promise<ServerRoleResult> {
  try {
    const token = await getFirebaseIdToken();
    if (!token) return { kind: 'unavailable' };
    const resp = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      credentials: 'include',
    });
    if (resp.status === 401 || resp.status === 403) return { kind: 'denied' };
    if (!resp.ok) return { kind: 'unavailable' };
    const data = (await resp.json()) as { authenticated?: boolean; user?: ServerRolePayload['user']; role?: ServerRolePayload['role']; entitlement?: ServerEntitlement; permissions?: ServerRolePayload['permissions']; verifiedAt?: number };
    if (data.authenticated !== true || !data.user?.id || !data.role || !data.permissions) {
      return { kind: 'unavailable' };
    }
    return {
      kind: 'ok',
      payload: {
        authenticated: true,
        user: data.user,
        role: data.role,
        entitlement: data.entitlement ?? undefined,
        permissions: data.permissions,
        verifiedAt: typeof data.verifiedAt === 'number' ? data.verifiedAt : Date.now(),
      },
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
