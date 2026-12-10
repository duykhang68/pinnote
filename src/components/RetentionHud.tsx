import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock3 } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import {
  fetchRetentionStatus,
  formatRetentionClock,
  formatRetentionCumulative,
  syncRetentionDelta,
} from '../lib/retention';

/**
 * Live Retention Time HUD for /word-break (PRM-147) — authenticated only.
 *
 * One fixed-size strip (46px) swaps between the idle cumulative label and
 * the live HH:MM:SS counter, so the dual state never shifts layout (CLS=0).
 * Session seconds accumulate only while the tab is visible, the player
 * interacted within the last 90s, and the puzzle is not complete; deltas
 * heartbeat to D1 every 30 active seconds and flush on hide/unload.
 */

const IDLE_AFTER_MS = 90_000;
const HEARTBEAT_ACTIVE_SECONDS = 30;

interface RetentionHudProps {
  googleSub: string | null;
  locale: SupportedLocale;
  paused?: boolean;
}

export const RetentionHud: React.FC<RetentionHudProps> = ({ googleSub, locale, paused = false }) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const baseTotalRef = useRef(0);
  const sessionSecondsRef = useRef(0);
  const syncedBaselineRef = useRef(0);
  const lastActivityRef = useRef(0);
  const tokenRef = useRef<string | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const syncingRef = useRef(false);

  const flushSync = useCallback(async (keepalive = false) => {
    if (syncingRef.current || !googleSub) return;
    const sentBaseline = syncedBaselineRef.current;
    const delta = sessionSecondsRef.current - sentBaseline;
    if (delta <= 0) return;
    syncingRef.current = true;
    try {
      const res = await syncRetentionDelta(delta, { keepalive, token: tokenRef.current });
      if (res) {
        // Server total already includes the credited seconds; advance the
        // baseline only by what was credited so any clamped remainder stays
        // pending (display = base + (session - baseline), never doubled).
        baseTotalRef.current = res.totalSeconds;
        syncedBaselineRef.current += res.creditedSeconds ?? delta;
      }
    } finally {
      syncingRef.current = false;
    }
  }, [googleSub]);

  // Initial authoritative total + cached token for keepalive flushes.
  useEffect(() => {
    if (!googleSub) {
      setLoaded(false);
      setDisplaySeconds(0);
      setIsActive(false);
      baseTotalRef.current = 0;
      sessionSecondsRef.current = 0;
      syncedBaselineRef.current = 0;
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const { getFirebaseIdToken } = await import('../lib/googleAuth');
        tokenRef.current = await getFirebaseIdToken();
      } catch { /* sync will re-resolve the token */ }
      const status = await fetchRetentionStatus();
      if (!alive) return;
      if (status) {
        baseTotalRef.current = status.totalSeconds;
        setDisplaySeconds(status.totalSeconds + (sessionSecondsRef.current - syncedBaselineRef.current));
      }
      setLoaded(true);
    })();
    return () => { alive = false; };
  }, [googleSub]);

  // Any interaction inside the game counts as "playing".
  useEffect(() => {
    if (!googleSub) return;
    const poke = () => { lastActivityRef.current = Date.now(); };
    window.addEventListener('pointerdown', poke, true);
    window.addEventListener('keydown', poke, true);
    return () => {
      window.removeEventListener('pointerdown', poke, true);
      window.removeEventListener('keydown', poke, true);
    };
  }, [googleSub]);

  // 1s ticker: accumulate only while visible + recently active + not paused.
  useEffect(() => {
    if (!googleSub) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const recentlyActive = lastActivityRef.current !== 0 && now - lastActivityRef.current <= IDLE_AFTER_MS;
      const playing = !pausedRef.current && !document.hidden && recentlyActive;
      if (playing) {
        sessionSecondsRef.current += 1;
        if (sessionSecondsRef.current - syncedBaselineRef.current >= HEARTBEAT_ACTIVE_SECONDS) {
          void flushSync(false);
        }
      }
      setIsActive(playing);
      setDisplaySeconds(baseTotalRef.current + (sessionSecondsRef.current - syncedBaselineRef.current));
    }, 1000);
    return () => window.clearInterval(id);
  }, [googleSub, flushSync]);

  // Tab hidden / page unload: pause instantly and flush pending seconds.
  useEffect(() => {
    if (!googleSub) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setIsActive(false);
        void flushSync(false);
      } else {
        lastActivityRef.current = Date.now();
      }
    };
    const onPageHide = () => { void flushSync(true); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [googleSub, flushSync]);

  // PRM-153 (CLS = 0): keep the 52px frame mounted for guests too, so the
  // HUD appearing after sign-in never pushes the Word-Break board down.
  if (!googleSub) {
    return (
      <div
        aria-hidden="true"
        className="h-[52px] px-3 border-b-2 border-transparent flex items-center"
        style={{ borderRadius: 0, boxShadow: 'none' }}
      />
    );
  }

  const value = isActive
    ? formatRetentionClock(displaySeconds)
    : formatRetentionCumulative(displaySeconds, locale);

  return (
    <div
      className="h-[52px] px-3 border-b-2 border-[#137333] bg-[#E6F4EA] flex items-center justify-between gap-2"
      style={{ borderRadius: 0, boxShadow: 'none' }}
      role="status"
      aria-label={pick({ vi: 'Thời gian tích luỹ', en: 'Accumulated retention time' })}
    >
      <span className="flex items-center gap-1.5 min-w-0 text-xs font-bold text-[#202124]">
        <Clock3 className="w-4 h-4 text-[#137333] shrink-0" />
        <span
          aria-hidden="true"
          className="w-[8px] h-[8px] shrink-0 bg-[#137333]"
          style={{ borderRadius: 0, visibility: isActive ? 'visible' : 'hidden' }}
        />
        <span className="truncate">{pick({ vi: 'Thời gian tích luỹ', en: 'Accumulated time' })}</span>
      </span>
      <span
        className="font-mono-num text-sm font-bold text-[#137333] shrink-0 tabular-nums"
        style={{
          fontFamily: "'JetBrains Mono', ui-monospace, monospace",
          fontVariantNumeric: 'tabular-nums',
          minWidth: '200px',
          textAlign: 'right',
        }}
      >
        {loaded ? value : '—'}
      </span>
    </div>
  );
};
