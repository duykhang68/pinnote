import { useEffect, useState } from 'react';
import { fetchRetentionStatus } from '../lib/retention';

const REFRESH_MS = 60_000;

/**
 * Cumulative Word-Break retention time for the signed-in account, read from
 * the D1 ledger (`GET /api/retention/status` → `totalSeconds`). This is the
 * exact counter the /word-break Retention HUD writes; it only ever grows
 * (hint exchanges spend `availableSeconds`, never `totalSeconds`), so it is
 * the free-unlock source for /word-break/labubu and /pet-club.
 *
 * Guests get `{ totalSeconds: 0, loaded: true, signedIn: false }` without a
 * network call. Signed-in users refresh every 60s while the tab is visible.
 */
export function useWordBreakRetentionTotal(googleSub: string | null): {
  totalSeconds: number;
  loaded: boolean;
  signedIn: boolean;
} {
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [loaded, setLoaded] = useState(!googleSub);

  useEffect(() => {
    if (!googleSub) {
      setTotalSeconds(0);
      setLoaded(true);
      return;
    }
    let alive = true;
    setLoaded(false);
    const load = async () => {
      const status = await fetchRetentionStatus();
      if (!alive) return;
      if (status) setTotalSeconds(Math.max(0, Math.floor(status.totalSeconds)));
      setLoaded(true);
    };
    void load();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [googleSub]);

  return { totalSeconds, loaded, signedIn: Boolean(googleSub) };
}
