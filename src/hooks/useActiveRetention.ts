import { useEffect, useRef, useState } from 'react';

/**
 * Genuine active-engagement tracker for the Labubu retention economy.
 *
 * - Seconds accumulate in a ref (no per-second re-render of the whole app);
 *   `minuteTick` changes once per earned minute so consumers can bank minutes.
 * - Counts only while the tab is visible; a tick gap > 5s (suspended tab,
 *   throttled background timer, long hidden stretch) contributes nothing, so
 *   idle/hidden time never inflates retention.
 * - Session-scoped: persistence is decided by consumers (paid accounts bank
 *   minutes into their sanctuary; Guest/Free progress stays ephemeral).
 */
export function useActiveRetention(): {
  secondsRef: React.MutableRefObject<number>;
  minuteTick: number;
} {
  const secondsRef = useRef(0);
  const [minuteTick, setMinuteTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let lastTick = Date.now();
    const onVisibility = () => {
      lastTick = Date.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const id = window.setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - lastTick;
      lastTick = now;
      if (document.hidden) return;
      if (elapsedMs > 5000) return;
      const before = secondsRef.current;
      secondsRef.current += Math.max(1, Math.round(elapsedMs / 1000));
      if (Math.floor(secondsRef.current / 60) !== Math.floor(before / 60)) {
        setMinuteTick((t) => t + 1);
      }
    }, 1000);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return { secondsRef, minuteTick };
}
