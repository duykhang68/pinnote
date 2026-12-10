import { useEffect } from 'react';
import type React from 'react';

export const SMART_JUMP_EXPAND_EVENT = 'pinnote:smart-jump-expand';

export interface SmartJumpOptions {
  behavior?: ScrollBehavior;
  extraOffset?: number;
  updateHash?: boolean;
}

/**
 * Deterministic heading slug for Markdown H1/H2/H3 anchor targets (supports Vietnamese diacritics).
 */
export function slugifyHeading(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'section';
}

/**
 * Dynamically measures the bottom edge of all visible sticky/fixed top headers
 * (desktop 44px utility bar + 52px main header + safe-area inset) plus a crisp
 * 12px breathing clearance so smart-jump targets never tuck beneath top chrome.
 */
export function getStickyHeaderOffsetPx(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 112;
  let maxBottom = 0;
  const stickyNodes = document.querySelectorAll<HTMLElement>('[data-sticky-header="true"]');
  stickyNodes.forEach((el) => {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    if (style.position !== 'sticky' && style.position !== 'fixed') return;
    const rect = el.getBoundingClientRect();
    if (rect.height > 0 && rect.top < window.innerHeight / 2 && rect.bottom > maxBottom) {
      maxBottom = rect.bottom;
    }
  });
  if (maxBottom > 0) {
    return Math.ceil(maxBottom) + 12;
  }
  return window.innerWidth >= 1024 ? 112 : 68;
}

function resolveScrollBehavior(requested?: ScrollBehavior): ScrollBehavior {
  if (requested) return requested;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return 'auto';
  }
  return 'smooth';
}

let activeJumpToken = 0;

/**
 * Scrolls the viewport to exact Y coordinates for `el`, accounting for live sticky headers,
 * and runs one post-settle verification check so layout expansion never causes drift.
 */
export function smartJumpToElement(
  el: HTMLElement | null | undefined,
  options: SmartJumpOptions = {}
): boolean {
  if (!el || typeof window === 'undefined') return false;
  const behavior = resolveScrollBehavior(options.behavior);
  const extraOffset = options.extraOffset ?? 0;

  const computeTargetY = (): { targetY: number; offset: number } => {
    const offset = getStickyHeaderOffsetPx() + extraOffset;
    const rect = el.getBoundingClientRect();
    const targetY = Math.max(0, Math.round(window.scrollY + rect.top - offset));
    return { targetY, offset };
  };

  const { targetY } = computeTargetY();
  window.scrollTo({ top: targetY, behavior });

  // Single-flight (OG/smart-jump fix): a newer jump supersedes this settle
  // loop, so a stale correction can never fight the current scroll.
  const token = ++activeJumpToken;

  // Post-settle correction: poll until the scroll position is stable for
  // two consecutive checks (80ms apart), then snap onto the exact target
  // if expansion/image layout drifted it by more than 4px. Replaces the
  // old fixed 550ms fallback, which fired mid-animation on long jumps
  // (tall blog posts) and froze the scroll at wrong coordinates.
  let lastScrollY = -1;
  let stableChecks = 0;
  let attempts = 0;
  const tick = () => {
    if (token !== activeJumpToken || !document.contains(el)) return;
    const y = window.scrollY;
    if (Math.abs(y - lastScrollY) < 1) stableChecks += 1;
    else stableChecks = 0;
    lastScrollY = y;
    const { targetY: settledY, offset } = computeTargetY();
    const drift = Math.abs(el.getBoundingClientRect().top - offset);
    if (stableChecks >= 2 || attempts >= 20) {
      if (drift > 4) window.scrollTo({ top: settledY, behavior: 'auto' });
      return;
    }
    attempts += 1;
    window.setTimeout(tick, 80);
  };
  window.setTimeout(tick, behavior === 'smooth' ? 120 : 60);

  return true;
}

/**
 * Smart-jump to any element by ID across the entire site:
 * 1. Broadcasts `pinnote:smart-jump-expand` so collapsed target sections expand immediately.
 * 2. Polls until the target's document position is stable (expansion/image layout settled).
 * 3. Scrolls to exact measured Y coordinates beneath sticky headers with zero drift.
 */
export function smartJumpToId(rawId: string, options: SmartJumpOptions = {}): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  let id = rawId.replace(/^#/, '').trim();
  try {
    id = decodeURIComponent(id);
  } catch {
    // Keep raw id when percent-decoding fails
  }
  if (!id) return false;

  if (options.updateHash) {
    try {
      const nextUrl = `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`;
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore history restrictions in sandboxed iframes
    }
  }

  // Ask any matching collapsed section (or ancestor of the target) to expand first.
  window.dispatchEvent(new CustomEvent<{ id: string }>(SMART_JUMP_EXPAND_EVENT, { detail: { id } }));

  // Wait for layout to stabilise before measuring: expanding a collapsed
  // section (blog TOC / alt-language body) or decoding the cover image can
  // shift the target for well over two animation frames, which is how the
  // old fixed two-frame wait landed on stale coordinates. Poll the
  // target's document position every 50ms until it holds still twice
  // (max ~600ms), then jump.
  let lastDocY: number | null = null;
  let stableChecks = 0;
  let attempts = 0;
  const attempt = () => {
    const target = document.getElementById(id);
    if (!target) {
      if (attempts < 12) {
        attempts += 1;
        window.setTimeout(attempt, 50);
      }
      return;
    }
    const docY = Math.round(window.scrollY + target.getBoundingClientRect().top);
    if (lastDocY !== null && Math.abs(docY - lastDocY) < 2) stableChecks += 1;
    else stableChecks = 0;
    lastDocY = docY;
    if (stableChecks >= 2 || attempts >= 12) {
      smartJumpToElement(target, options);
      return;
    }
    attempts += 1;
    window.setTimeout(attempt, 50);
  };
  window.requestAnimationFrame(attempt);

  return true;
}

/**
 * Hook for collapsible sections: auto-expands when smart-jump targets this section's ID
 * or any element nested inside `containerRef`.
 */
export function useSmartJumpExpand(
  sectionId: string,
  onExpand: () => void,
  containerRef?: React.RefObject<HTMLElement | null>
): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (event: Event) => {
      const targetId = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!targetId) return;
      if (targetId === sectionId) {
        onExpand();
        return;
      }
      const root = containerRef?.current;
      if (root) {
        const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(targetId)
          : targetId.replace(/["\\#.:]/g, '\\$&');
        if (root.querySelector(`#${escaped}`)) {
          onExpand();
        }
      }
    };
    window.addEventListener(SMART_JUMP_EXPAND_EVENT, handler);
    return () => window.removeEventListener(SMART_JUMP_EXPAND_EVENT, handler);
  }, [sectionId, onExpand, containerRef]);
}
