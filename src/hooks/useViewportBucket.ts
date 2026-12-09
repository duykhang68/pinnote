import { useEffect, useState } from 'react';

/**
 * Automatic viewport bucket derived from the device's REAL screen size.
 * There is intentionally no manual/user-facing preset switcher anymore:
 * narrow phones stack, tablets/foldables split, desktops use the wide shell.
 *
 * Driven by `matchMedia` change events, which fire ONLY when a breakpoint
 * is crossed (resize/rotate/device fold) — never per-pixel — so adapting to
 * a new bucket re-renders at most once per crossing and cannot thrash layout
 * (CLS = 0; all continuous layout itself is handled by CSS media queries).
 */
export type ViewportBucket = 'single' | 'duo' | 'desktop';

export const VIEWPORT_DUO_MIN_PX = 600;
export const VIEWPORT_DESKTOP_MIN_PX = 1024;

export function bucketForWidth(width: number): ViewportBucket {
  if (width >= VIEWPORT_DESKTOP_MIN_PX) return 'desktop';
  if (width >= VIEWPORT_DUO_MIN_PX) return 'duo';
  return 'single';
}

export function useViewportBucket(): ViewportBucket {
  const [bucket, setBucket] = useState<ViewportBucket>(() =>
    typeof window === 'undefined' ? 'desktop' : bucketForWidth(window.innerWidth),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const duoQuery = window.matchMedia(`(min-width: ${VIEWPORT_DUO_MIN_PX}px)`);
    const desktopQuery = window.matchMedia(`(min-width: ${VIEWPORT_DESKTOP_MIN_PX}px)`);
    const update = () => {
      setBucket(desktopQuery.matches ? 'desktop' : duoQuery.matches ? 'duo' : 'single');
    };
    update();
    duoQuery.addEventListener('change', update);
    desktopQuery.addEventListener('change', update);
    return () => {
      duoQuery.removeEventListener('change', update);
      desktopQuery.removeEventListener('change', update);
    };
  }, []);

  return bucket;
}
