import React from 'react';

/**
 * Shared site layout primitives (PRM-158) — the Pet Club spatial grammar
 * (`src/lib/layoutArchitecture.ts`) codified as color-agnostic structure.
 *
 * ZERO palette literals in this file: surfaces/borders/text come from the
 * host page's existing theme variables (`--ws-*`), so adopting a primitive
 * can never recolor a page. Geometry is flat 0px with reserved heights —
 * see the CLS tokens in layoutArchitecture.ts.
 */

interface SiteShellProps {
  children: React.ReactNode;
  className?: string;
}

/** Unified container: centered `max-w-[1100px]`, full width below it (390px-safe). */
export const SiteShell: React.FC<SiteShellProps> = ({ children, className = '' }) => (
  <div className={`mx-auto w-full max-w-[1100px] ${className}`}>{children}</div>
);

/** Page zone stack at the Pet Club cadence (`space-y-5`). */
export const ZoneStack: React.FC<SiteShellProps> = ({ children, className = '' }) => (
  <div className={`space-y-5 ${className}`}>{children}</div>
);

interface PageHeroProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned action slot (single fixed-height control, CLS = 0). */
  actions?: React.ReactNode;
  /** Caller-owned 3px top strip (reserved `h-[3px]` slot when provided). */
  topStrip?: React.ReactNode;
  className?: string;
}

/** Hero zone: 3px strip slot + `p-4 sm:p-5`, eyebrow/title/subtitle left, actions right. */
export const PageHero: React.FC<PageHeroProps> = ({
  eyebrow,
  title,
  subtitle,
  actions,
  topStrip,
  className = '',
}) => (
  <header className={`bg-[var(--ws-surface)] border border-[var(--ws-ink)] ${className}`}>
    {topStrip ? <div className="h-[3px] w-full overflow-hidden">{topStrip}</div> : null}
    <div className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          {eyebrow ? (
            <p className="font-mono-num text-[10px] font-bold tracking-wide uppercase text-[var(--ws-muted)]">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="text-xl font-bold tracking-tight text-[var(--ws-ink)]">{title}</h1>
          {subtitle ? (
            <p className="text-xs leading-relaxed text-[var(--ws-muted)] max-w-[62ch]">{subtitle}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  </header>
);

interface SectionPanelProps {
  id?: string;
  ariaLabelledBy?: string;
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  titleId?: string;
  actions?: React.ReactNode;
  /** `accent` uses the host `--ws-accent`; default inherits muted ink. */
  eyebrowTone?: 'muted' | 'accent';
  /** Set false when children own their internal margins (Pet Club style). */
  padded?: boolean;
  children: React.ReactNode;
  className?: string;
}

/** Hairline section frame: header `px-4 pt-4`, body padded 16px → 20px. */
export const SectionPanel: React.FC<SectionPanelProps> = ({
  id,
  ariaLabelledBy,
  eyebrow,
  title,
  titleId,
  actions,
  eyebrowTone = 'muted',
  padded = true,
  children,
  className = '',
}) => (
  <section
    id={id}
    aria-labelledby={ariaLabelledBy ?? titleId}
    className={`bg-[var(--ws-surface)] border border-[var(--ws-border)] ${className}`}
  >
    {eyebrow || title || actions ? (
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4">
        <div className="min-w-0">
          {eyebrow ? (
            <p
              className={`text-[10px] font-bold tracking-wide uppercase ${
                eyebrowTone === 'accent' ? 'text-[var(--ws-accent)]' : 'text-[var(--ws-muted)]'
              }`}
            >
              {eyebrow}
            </p>
          ) : null}
          {title ? (
            <h2 id={titleId} className="text-base font-bold text-[var(--ws-ink)]">
              {title}
            </h2>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    ) : null}
    <div className={padded ? 'px-4 pb-4 pt-3 sm:px-5 sm:pb-5' : ''}>{children}</div>
  </section>
);

/** Two-rail split: stacks at 390px/780px, `lg:grid-cols-2 gap-5` on desktop. */
export const SplitGrid: React.FC<SiteShellProps> = ({ children, className = '' }) => (
  <div className={`grid grid-cols-1 lg:grid-cols-2 gap-5 items-start ${className}`}>{children}</div>
);

/** Stat trio rail from the Pet Club hero (`sm:grid-cols-3 gap-2`). */
export const StatTrio: React.FC<SiteShellProps> = ({ children, className = '' }) => (
  <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2 ${className}`}>{children}</div>
);

interface StatCellProps {
  label: React.ReactNode;
  value: React.ReactNode;
  meta?: React.ReactNode;
  tinted?: boolean;
}

/** Fixed `min-h-[64px]` stat cell so locale/text swaps never shift the rail. */
export const StatCell: React.FC<StatCellProps> = ({ label, value, meta, tinted = false }) => (
  <div
    className={`border border-[var(--ws-border)] px-3 py-2.5 min-h-[64px] ${
      tinted ? 'bg-[var(--ws-canvas)]' : ''
    }`}
  >
    <span className="block text-[10px] font-semibold text-[var(--ws-muted)]">{label}</span>
    <strong className="block text-sm font-bold text-[var(--ws-ink)]">{value}</strong>
    {meta ? (
      <span className="block text-[11px] text-[var(--ws-muted)]">{meta}</span>
    ) : null}
  </div>
);

/** Bottom/side action rail with a reserved 40px row (CLS = 0 while CTAs change state). */
export const ActionRail: React.FC<SiteShellProps> = ({ children, className = '' }) => (
  <div className={`flex min-h-[40px] flex-wrap items-center gap-2 ${className}`}>{children}</div>
);
