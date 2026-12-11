import React from 'react';

// PRM-172: resilient dynamic-import loading. After a new deploy the hashed
// chunk URLs change, so an older cached HTML shell (browser cache, Service
// Worker runtime cache, or a long-lived tab) can request chunks that no
// longer exist and the import rejects with "Failed to fetch dynamically
// imported module: .../assets/<Name>-<oldHash>.js". These helpers detect
// that failure class, clear stale caches, and reload exactly once (with a
// timestamp guard so a still-broken deploy can never reload-loop).

const RECOVERY_STORAGE_KEY = 'pinnote_chunk_recovery_ts';
const RECOVERY_WINDOW_MS = 60_000;

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /dynamically imported module/i.test(message) ||
    /ChunkLoadError/i.test(message) ||
    /Loading chunk/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /Failed to load module script/i.test(message)
  );
}

export function canAttemptChunkRecovery(now: number = Date.now()): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RECOVERY_STORAGE_KEY) ?? 0);
    const elapsed = now - last;
    return !Number.isFinite(last) || last <= 0 || elapsed >= RECOVERY_WINDOW_MS;
  } catch {
    return true;
  }
}

export async function clearStaleCaches(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Ignore cleanup errors and proceed to reload.
  }
}

/**
 * One-shot recovery: purge Service Worker + Cache Storage, then reload so
 * the fresh HTML shell references the current chunk hashes. Returns false
 * when a recovery already ran inside the guard window (loop protection) —
 * callers should then surface their error boundary UI instead of reloading.
 */
export async function recoverFromChunkErrorOnce(options?: { force?: boolean }): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!options?.force && !canAttemptChunkRecovery()) return false;
  try {
    window.sessionStorage.setItem(RECOVERY_STORAGE_KEY, String(Date.now()));
  } catch {
    // Storage unavailable (private mode): fall through to the reload.
  }
  await clearStaleCaches();
  window.location.reload();
  return true;
}

export async function importWithRecovery<T>(
  loader: () => Promise<T>,
): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    if (isChunkLoadError(error) && (await recoverFromChunkErrorOnce())) {
      // The page is reloading; stay pending so no error UI flashes first.
      return new Promise<T>(() => {});
    }
    throw error;
  }
}

/** React.lazy replacement that routes stale-chunk failures through the one-shot recovery above. */
export function safeLazy<M, P>(
  loader: () => Promise<M>,
  select: (mod: M) => React.ComponentType<P>,
): React.LazyExoticComponent<React.ComponentType<P>> {
  return React.lazy(async () => {
    const mod = await importWithRecovery(loader);
    return { default: select(mod) };
  });
}

/**
 * Vite fires `vite:preloadError` when a preload of a dynamic chunk fails
 * (the stale-hash case). Prevent the default console spam and run the same
 * one-shot recovery instead of letting the error surface to the user.
 */
export function registerChunkPreloadErrorHandler(): void {
  if (typeof window === 'undefined') return;
  const target = window as unknown as {
    addEventListener: (type: string, listener: (event: Event) => void) => void;
  };
  target.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void recoverFromChunkErrorOnce();
  });
}
