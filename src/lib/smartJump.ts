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

  // Post-settle correction (PRM-153): if collapsing/expanding sections
  // shifted height during the initial scroll, snap cleanly onto the exact
  // target once scrolling settles (`scrollend`), with a 550ms fallback for
  // engines without it (and for instant jumps).
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    window.removeEventListener('scrollend', settle);
    window.clearTimeout(fallbackId);
    if (!document.contains(el)) return;
    const { targetY: settledY, offset } = computeTargetY();
    const currentTop = el.getBoundingClientRect().top;
    if (Math.abs(currentTop - offset) > 4) {
      window.scrollTo({ top: settledY, behavior: 'auto' });
    }
  };
  const fallbackId = window.setTimeout(settle, behavior === 'smooth' ? 550 : 60);
  if (behavior === 'smooth' && typeof window.addEventListener === 'function') {
    window.addEventListener('scrollend', settle);
  }

  return true;
}

/**
 * Smart-jump to any element by ID across the entire site:
 * 1. Broadcasts `pinnote:smart-jump-expand` so collapsed target sections expand immediately.
 * 2. Waits two animation frames for React + browser layout to commit expanded dimensions.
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

  const performScroll = () => {
    const target = document.getElementById(id);
    if (!target) return;
    smartJumpToElement(target, options);
  };

  // Wait two frames so React commits expanded state and layout measurements reflect real heights.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      performScroll();
    });
  });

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
