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
 * Flat & Static UI: scrolling is native and instantaneous — no measured sticky
 * header offset, no smooth glide, no polling loop and no post-settle drift
 * correction. Anchors are still reachable; they simply never jump to an
 * uneven, individually measured coordinate.
 */
export function smartJumpToElement(
  el: HTMLElement | null | undefined,
  _options: SmartJumpOptions = {}
): boolean {
  if (!el || typeof window === 'undefined') return false;
  el.scrollIntoView({ block: 'start', behavior: 'auto' });
  return true;
}

/**
 * Flat & Static UI anchor resolution: expand matching collapsed sections,
 * then land at the element's natural top edge in one instant native scroll.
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

  window.dispatchEvent(new CustomEvent<{ id: string }>(SMART_JUMP_EXPAND_EVENT, { detail: { id } }));

  window.requestAnimationFrame(() => {
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ block: 'start', behavior: 'auto' });
  });

  return true;
}

/**
 * Hook for collapsible sections: auto-expands when an anchor targets this
 * section's ID or any element nested inside `containerRef`.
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
