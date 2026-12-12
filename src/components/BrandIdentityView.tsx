import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  Maximize2,
  Megaphone,
  Palette,
  ShieldCheck,
  StickyNote,
} from 'lucide-react';
import {
  BrandScreenPreview,
  type PreviewViewport,
  type ScreenGalleryId,
} from './BrandScreenPreviews';
import { MarkdownRenderer } from './MarkdownRenderer';
import { useViewportBucket } from '../hooks/useViewportBucket';
import type { BrandingKitContent, NoticeEntry } from '../types/admin';
import { isNoticePubliclyVisible } from '../lib/adminStore';
import { SectionPanel } from './layout/SiteLayout';
import { SITE_LAYOUT_TOKENS } from '../lib/layoutArchitecture';
import { MonetizationBlueprintSection } from './MonetizationBlueprintSection';

interface BrandIdentityViewProps {
  locale?: 'vi' | 'en';
  notices: NoticeEntry[];
  brandingKit: BrandingKitContent;
  isAdmin?: boolean;
  highlightedNoticeId?: string | null;
  scrollToNoticesNonce?: number;
  onOpenAdminBrandingEditor?: () => void;
  onOpenUserGuide?: () => void;
  /** Opens /pricing from the Monetization Blueprint section. */
  onOpenPricing?: () => void;
  onBackToWorkspace: () => void;
  onToast: (message: string) => void;
}

interface ColorSwatchSpec {
  name: string;
  hex: string;
  role: string;
  textColor: string;
  bordered?: boolean;
}

const V1_SWATCHES: ColorSwatchSpec[] = [
  { name: 'Forest Primary', hex: '#1B4332', role: 'Headers, CTAs, active tabs', textColor: '#FFFFFF' },
  { name: 'Forest Hover', hex: '#2D6A4F', role: 'Hover accents & secondary bars', textColor: '#FFFFFF' },
  { name: 'Soft Pink Tint', hex: '#FBF2F6', role: 'Active note highlight surface', textColor: '#1B4332', bordered: true },
  { name: 'Neutral Border', hex: '#D1D5DB', role: '1px card dividers', textColor: '#111827', bordered: true },
  { name: 'Pure Paper', hex: '#FFFFFF', role: 'Main writing canvas', textColor: '#111827', bordered: true },
];

const V2_SWATCHES: ColorSwatchSpec[] = [
  { name: 'Brand Blue', hex: '#4285F4', role: 'Primary CTA, 3px tab bar, PN logo', textColor: '#FFFFFF' },
  { name: 'Success Green', hex: '#34A853', role: 'Pro badges, Pane 2, confirm CTAs', textColor: '#FFFFFF' },
  { name: 'Alert Red', hex: '#EA4335', role: 'Errors & destructive actions only (reserved)', textColor: '#FFFFFF' },
  { name: 'Pass Yellow', hex: '#FBBC05', role: 'Review PASS pills, offline banner', textColor: '#202124' },
  { name: 'Primary Ink', hex: '#202124', role: 'Headings, toasts, modal borders', textColor: '#FFFFFF' },
  { name: 'Muted Ink', hex: '#5F6368', role: 'Inactive icons & metadata', textColor: '#FFFFFF' },
  { name: 'Hairline Border', hex: '#DADCE0', role: '1px structural dividers', textColor: '#202124', bordered: true },
  { name: 'Canvas Track', hex: '#F8F9FA', role: 'Outer backdrop & input fill', textColor: '#202124', bordered: true },
];

/** Every unique brand-kit color (docs/brand-kit.md §2), deduped by hex. */
const BRAND_KIT_PALETTE: ColorSwatchSpec[] = [...V1_SWATCHES, ...V2_SWATCHES].filter(
  (swatch, index, all) => all.findIndex((other) => other.hex === swatch.hex) === index
);

/** Usage notes shown in the Color Palette sub-page (docs/brand-kit.md §5). */
const PALETTE_USAGE_NOTES: Record<string, string> = {
  '#1B4332': 'Mực khối tiếng Việt trong bài blog công khai (song đôi VI→EN)',
  '#202124': 'Mực khối tiếng Anh mặc định trong bài blog công khai',
  '#EA4335': 'Chỉ dùng cho lỗi thật và hành động phá huỷ',
};

const GALLERY_SCREENS: Array<{
  id: ScreenGalleryId;
  title: string;
  v1Summary: string;
  v2Summary: string;
}> = [
  {
    id: 'workspace',
    title: '01. Main Quick Note & Dual Scratchpad Workspace',
    v1Summary: 'Single-hue Forest Green header with stacked cards and soft pink highlight.',
    v2Summary: 'Dual-pane iPhone Duo 780px split with Blue Pane 1 + Green Pane 2 & 3px active bars.',
  },
  {
    id: 'folders',
    title: '02. Folder Organization & Color-Coded Note Cards',
    v1Summary: 'Horizontal tab strip with uniform forest borders and inline text input.',
    v2Summary: '52px sticky header folder dropdown, square + button, 0px modal, and 4-color badges.',
  },
  {
    id: 'focus-themes',
    title: '03. Focus Mode & Theme Switcher',
    v1Summary: 'Monochrome canvas without frosted paywall preview and compact side drawer.',
    v2Summary: 'Frosted paywall backdrop (rgba(241,243,244,0.86) blur 8px) and 2-column swatch grid.',
  },
  {
    id: 'pro-upgrade',
    title: '04. Freemium / Pro Upgrade & License Activation',
    v1Summary: 'Vertical single-column tier list with forest CTA and embedded review box.',
    v2Summary: '3-column Duo pricing grid, Green PRO activation, and Yellow PASS review badge.',
  },
];

const TELEX_CHARS = [
  { char: 'P', kind: 'Consonant', safe: 'No Telex trigger' },
  { char: 'i', kind: 'Vowel', safe: 'Unique vowel (no ii rule)' },
  { char: 'n', kind: 'Consonant', safe: 'Clean syllable close' },
  { char: 'N', kind: 'Consonant', safe: 'Clean second onset' },
  { char: 'o', kind: 'Vowel', safe: 'Single o (no oo → ô)' },
  { char: 't', kind: 'Consonant', safe: 'Zero s/f/r/x/j/w' },
  { char: 'e', kind: 'Vowel', safe: 'Single e (no ee → ê)' },
];

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const BrandIdentityView: React.FC<BrandIdentityViewProps> = ({
  locale = 'vi',
  notices,
  brandingKit,
  isAdmin = false,
  highlightedNoticeId,
  scrollToNoticesNonce = 0,
  onOpenAdminBrandingEditor,
  onOpenUserGuide,
  onOpenPricing,
  onBackToWorkspace,
  onToast,
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const publishedNotices = notices.filter((n) => isNoticePubliclyVisible(n));
  const publishedBrandPosts = brandingKit.posts.filter((p) => p.status === 'published');
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'v1' | 'v2'>('all');
  // Screen previews follow the visitor's REAL viewport automatically —
  // no manual width-preset picker in the production UI.
  const viewportBucket = useViewportBucket();
  const previewViewport: PreviewViewport = viewportBucket === 'single' ? 'single' : 'duo';
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [noticeFilter, setNoticeFilter] = useState<'all' | 'press' | 'general'>('all');
  const [flashingId, setFlashingId] = useState<string | null>(null);
  const noticesSectionRef = useRef<HTMLElement | null>(null);
  const noticeCardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    const shouldScroll =
      scrollToNoticesNonce > 0 ||
      (typeof window !== 'undefined' && window.location.hash === '#notices');
    if (!shouldScroll) return;

    // Ensure clicked notice is visible in the active filter
    if (highlightedNoticeId) {
      setNoticeFilter('all');
      setFlashingId(highlightedNoticeId);
    }

    // Flat & Static UI: highlight/flash only — never auto-scroll to a notice.
    const flashTimer = highlightedNoticeId
      ? window.setTimeout(() => setFlashingId(null), 2600)
      : null;

    return () => {
      if (flashTimer) window.clearTimeout(flashTimer);
    };
  }, [highlightedNoticeId, scrollToNoticesNonce]);

  const filteredNotices = publishedNotices.filter((n) => {
    if (noticeFilter === 'press') return n.category === 'press';
    if (noticeFilter === 'general') return n.category === 'notice' || n.category === 'urgent';
    return true;
  });
  const [demoSegment, setDemoSegment] = useState<'a' | 'b' | 'c'>('a');
  const [demoNavTab, setDemoNavTab] = useState<'notes' | 'focus' | 'themes' | 'backup'>('notes');

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      onToast(`Copied ${hex} to clipboard.`);
      window.setTimeout(() => setCopiedHex(null), 1300);
    } catch {
      onToast(`Color token: ${hex}`);
    }
  };

  const handleExportBrandKitMd = () => {
    const markdown = `# PinNote — Brand Identity & V1→V2 Visual Evolution

## 1. Brand Identity
- **Brand Name:** PinNote
- **2-Letter Monogram:** PN (28x28px #4285F4 square badge, JetBrains Mono Bold White)
- **Tagline:** Dual-Screen Quick Notes — Zero-Latency Offline Scratchpad
- **Route:** /branding-identity

### Vietnamese Telex Typing Safety
- Letters: P - i - n - N - o - t - e
- Zero tone triggers (s, f, r, x, j, w)
- Zero consonant transform (dd → đ)
- Zero duplicate vowels (aa, ee, oo, aw, ow, uw)
- Result: 100% immune to accidental Telex conversion on UniKey, EVKey, macOS, and iOS.

## 2. Color Evolution

### Version 1 (V1 — Initial Concept Palette)
- Forest Primary: #1B4332
- Forest Hover: #2D6A4F
- Soft Pink Highlight: #FBF2F6
- Neutral Border: #D1D5DB
- Pure Surface: #FFFFFF

### Version 2 (V2 — TripSplit-Inspired 4-Color Flat Palette)
- Primary Brand Blue: #4285F4
- Pro / Success Green: #34A853
- Error / Danger Red (reserved: errors & destructive only): #EA4335
- Highlight / Pass Yellow: #FBBC05 (with #202124 ink)
- Outer Canvas: #F8F9FA
- Card / Header / Nav Surface: #FFFFFF
- Primary Ink: #202124
- Secondary Muted Text: #5F6368
- Hairline Divider: #DADCE0

## 3. Typography & Geometry
- Primary UI Font: "Be Vietnam Pro" (400, 500, 600, 700)
- Monospace / Numbers: "JetBrains Mono" (tabular-nums)
- Border Radius: 0px !important globally
- Drop Shadows: None (hierarchy via 1px #DADCE0 borders & 3px active bars)
- Layout Modes: iPhone Duo (780px 2-column split) & Single Phone (390px)

## 4. Long-form Typography & Spacing (Public Blog /.blog)
Canonical file in repo: docs/brand-kit.md (keep both in sync in the same commit).
- Measure: max 75ch
- Body text: 15px / line-height 1.75 / letter-spacing 0.005em
- H1: 28px / 1.25 / -0.02em, above 40px below 16px
- H2: 21px / 1.3 / -0.015em, above 40px below 12px
- H3: 17px / 1.4 / -0.01em, above 32px below 8px
- Vietnamese blocks ink: Forest Primary #1B4332; English blocks: Primary Ink #202124
- Blog posts must ship paired VI+EN files with 1:1 markdown blocks (see docs/brand-kit.md sections 5-6)
`;
    downloadFile('pinnote-brand-kit-v2.md', markdown, 'text/markdown;charset=utf-8');
    onToast('Exported PinNote Brand Kit Summary (.md).');
  };

  const handleExportTokensJson = () => {
    const tokens = {
      brand: {
        name: 'PinNote',
        monogram: 'PN',
        tagline: 'Dual-Screen Quick Notes — Zero-Latency Offline Scratchpad',
        telexSafe: true,
      },
      typography: {
        sans: '"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      },
      geometry: {
        borderRadius: '0px',
        boxShadow: 'none',
        headerHeight: '52px',
        bottomNavHeight: '58px',
        duoWidth: '780px',
        singlePhoneWidth: '390px',
      },
      palettes: {
        v1Legacy: Object.fromEntries(V1_SWATCHES.map((s) => [s.name, s.hex])),
        v2Current: Object.fromEntries(V2_SWATCHES.map((s) => [s.name, s.hex])),
      },
    };
    downloadFile('pinnote-design-tokens.json', JSON.stringify(tokens, null, 2), 'application/json;charset=utf-8');
    onToast('Exported PinNote Design Tokens (.json).');
  };

  return (
    <div className="space-y-5">
      {/* Top Brand Book Banner */}
      <section className="bg-[var(--ws-surface)] border border-[#202124] divide-y divide-[#DADCE0]">
        <div className="h-[3px] w-full grid grid-cols-4">
          <span className="bg-[#4285F4]" />
          <span className="bg-[#34A853]" />
          <span className="bg-[#FBBC05]" />
          <span className="bg-[#EA4335]" />
        </div>
        <div className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#4285F4] text-white">
                /branding-identity
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#34A853] text-white">
                {brandingKit.versionBadge}
              </span>
            </div>
            <h1 className="text-base font-bold tracking-tight text-[var(--ws-ink)]">
              {brandingKit.heroTitle}
            </h1>
            <p className="text-xs text-[var(--ws-muted)]">
              {brandingKit.heroDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && onOpenAdminBrandingEditor && (
              <button
                type="button"
                onClick={onOpenAdminBrandingEditor}
                className="min-h-[38px] px-3 flex items-center gap-1.5 bg-[#34A853] hover:bg-[#2B8A43] text-white border border-[#34A853] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{pick('Sửa trong Studio quản trị', 'Edit in Admin Studio')}</span>
              </button>
            )}
            {onOpenUserGuide && (
              <button
                type="button"
                onClick={onOpenUserGuide}
                className="min-h-[38px] px-3 flex items-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{pick('Hướng dẫn người dùng song ngữ', 'Bilingual User Guide')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportBrandKitMd}
              className="min-h-[38px] px-3 flex items-center gap-1.5 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{pick('Xuất bộ nhận diện (.md)', 'Export Brand Kit (.md)')}</span>
            </button>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[38px] px-3 flex items-center gap-1.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Workspace</span>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION A — Brand Name, Monogram & Telex-Safe Rationale */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ws-ink)]">
            Section A · Brand Name &amp; Vietnamese Telex Safety
          </h2>
          <span className="text-[11px] font-mono-num text-[#34A853] font-bold">
            0 TELEX COLLISIONS
          </span>
        </div>

        <div className="duo-split-grid">
          {/* Identity & Monogram Specimen */}
          <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-4 flex items-center gap-4">
              {/* 56x56 Enlarged Monogram */}
              <div className="w-14 h-14 shrink-0 bg-[#4285F4] text-white flex flex-col justify-between">
                <div className="flex-1 flex items-center justify-center font-mono-num text-xl font-bold tracking-tighter">
                  PN
                </div>
                <div className="h-[4px] grid grid-cols-4">
                  <span className="bg-[#4285F4]" />
                  <span className="bg-[#34A853]" />
                  <span className="bg-[#FBBC05]" />
                  <span className="bg-[#EA4335]" />
                </div>
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tracking-tight text-[var(--ws-ink)]">
                    {brandingKit.brandName}
                  </span>
                  <span className="w-7 h-7 bg-[#4285F4] text-white inline-flex items-center justify-center font-mono-num text-xs font-bold">
                    {brandingKit.monogram}
                  </span>
                </div>
                <p className="text-xs text-[var(--ws-muted)] leading-snug">
                  {brandingKit.tagline}
                </p>
              </div>
            </div>

            {/* Typography Specimens */}
            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--ws-muted)]">
                  <span className="font-semibold text-[var(--ws-ink)]">{pick('Sans chính cho giao diện', 'Primary UI Sans')}</span>
                  <span className="font-mono-num">{pick('Be Vietnam Pro', 'Be Vietnam Pro')}</span>
                </div>
                <div className="p-2.5 bg-[var(--ws-canvas)] border border-[var(--ws-border)] space-y-1">
                  <div className="text-sm font-bold text-[var(--ws-ink)]">
                    Aa Bb Cc · Dual-screen quick notes
                  </div>
                  <div className="text-xs font-medium text-[var(--ws-muted)]">
                    Regular 400 · Medium 500 · SemiBold 600 · Bold 700
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--ws-muted)]">
                  <span className="font-semibold text-[var(--ws-ink)]">{pick('Mono số & mã', 'Numeric & Code Mono')}</span>
                  <span className="font-mono-num">{pick('JetBrains Mono · tabular-nums', 'JetBrains Mono · tabular-nums')}</span>
                </div>
                <div className="p-2.5 bg-[var(--ws-canvas)] border border-[var(--ws-border)] font-mono-num text-xs text-[var(--ws-ink)] flex flex-wrap justify-between gap-2">
                  <span>{pick('01 · $4/tháng · $99', '01 · $4/mo · $99')}</span>
                  <span>{pick('780px / 390px', '780px / 390px')}</span>
                  <span>PRO-2026-UNLOCK</span>
                </div>
              </div>
            </div>
          </div>

          {/* Telex-Safe Analysis */}
          <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--ws-ink)]">
                {brandingKit.telexHeading}
              </div>
              <p className="text-xs text-[var(--ws-muted)] leading-relaxed">
                {brandingKit.telexRationale}
              </p>

              <div className="grid grid-cols-7 border border-[var(--ws-border)] divide-x divide-[var(--ws-border)] bg-[var(--ws-canvas)]">
                {TELEX_CHARS.map((c, idx) => (
                  <div key={`${c.char}-${idx}`} className="py-2 text-center">
                    <div className="text-sm font-bold font-mono-num text-[#4285F4]">{c.char}</div>
                    <div className="text-[9px] font-mono-num text-[#34A853] font-bold">OK</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--ws-ink)]">
                Rejected Names (Telex Collision Examples)
              </div>
              <div className="border border-[var(--ws-border)] divide-y divide-[var(--ws-border)] text-[11px] font-mono-num">
                <div className="px-2.5 py-1.5 flex items-center justify-between bg-[#EA4335]/[0.06]">
                  <span>FastNote</span>
                  <span className="text-[#EA4335] font-bold">{pick('→ FátNote (a+s)', '→ FátNote (a+s)')}</span>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between bg-[#EA4335]/[0.06]">
                  <span>PadDuo</span>
                  <span className="text-[#EA4335] font-bold">{pick('→ Pađuo (d+d)', '→ Pađuo (d+d)')}</span>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between bg-[#34A853]/[0.08]">
                  <span className="font-bold text-[#202124]">PinNote</span>
                  <span className="text-[#34A853] font-bold">{pick('→ PinNote (AN TOÀN)', '→ PinNote (SAFE)')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — Color Palette Evolution (V1 Original vs. V2 TripSplit-Inspired) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ws-ink)]">
            Section B · Color Palette Evolution (Click Any Swatch to Copy)
          </h2>
          <button
            type="button"
            onClick={handleExportTokensJson}
            className="text-[11px] font-semibold font-mono-num text-[#4285F4] hover:underline cursor-pointer"
          >
            tokens.json
          </button>
        </div>

        <div className="duo-split-grid">
          {/* V1 Original Concept Palette */}
          <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ws-ink)]">
                  Version 1 (V1 — Initial Concept)
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#1B4332] text-white">
                  ARCHIVE
                </span>
              </div>
              <p className="text-[11px] text-[var(--ws-muted)] leading-relaxed">
                {brandingKit.v1Summary}
              </p>
            </div>

            <div className="divide-y divide-[var(--ws-border)]">
              {V1_SWATCHES.map((swatch) => (
                <button
                  key={`v1-${swatch.hex}`}
                  type="button"
                  onClick={() => handleCopyHex(swatch.hex)}
                  className="w-full p-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--ws-canvas)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 shrink-0 flex items-center justify-center font-mono-num text-[9px] font-bold"
                      style={{
                        backgroundColor: swatch.hex,
                        color: swatch.textColor,
                        border: swatch.bordered ? '1px solid #202124' : `1px solid ${swatch.hex}`,
                      }}
                    >
                      V1
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ws-ink)] truncate">
                        {swatch.name}
                      </div>
                      <div className="text-[11px] text-[var(--ws-muted)] truncate">
                        {swatch.role}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-[var(--ws-ink)] shrink-0">
                    {copiedHex === swatch.hex ? (
                      <Check className="w-3.5 h-3.5 text-[#34A853]" />
                    ) : (
                      <Copy className="w-3 h-3 text-[var(--ws-muted)]" />
                    )}
                    {swatch.hex}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* V2 TripSplit-Inspired 4-Color Palette */}
          <div className="bg-[var(--ws-surface)] border border-[#4285F4] divide-y divide-[var(--ws-border)]">
            <div className="h-[3px] w-full bg-[#4285F4]" />
            <div className="p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ws-ink)]">
                  Version 2 (V2 — TripSplit-Inspired)
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#4285F4] text-white">
                  CURRENT
                </span>
              </div>
              <p className="text-[11px] text-[var(--ws-muted)] leading-relaxed">
                {brandingKit.v2Summary}
              </p>
            </div>

            <div className="divide-y divide-[var(--ws-border)]">
              {V2_SWATCHES.map((swatch) => (
                <button
                  key={`v2-${swatch.hex}`}
                  type="button"
                  onClick={() => handleCopyHex(swatch.hex)}
                  className="w-full p-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--ws-canvas)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-8 h-8 shrink-0 flex items-center justify-center font-mono-num text-[9px] font-bold"
                      style={{
                        backgroundColor: swatch.hex,
                        color: swatch.textColor,
                        border: swatch.bordered ? '1px solid #202124' : `1px solid ${swatch.hex}`,
                      }}
                    >
                      V2
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ws-ink)] truncate">
                        {swatch.name}
                      </div>
                      <div className="text-[11px] text-[var(--ws-muted)] truncate">
                        {swatch.role}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono-num text-xs font-bold text-[var(--ws-ink)] shrink-0">
                    {copiedHex === swatch.hex ? (
                      <Check className="w-3.5 h-3.5 text-[#34A853]" />
                    ) : (
                      <Copy className="w-3 h-3 text-[var(--ws-muted)]" />
                    )}
                    {swatch.hex}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SUB-PAGE — Color Palette (collapsed by default): every brand-kit color illustrated */}
      <section className="bg-[var(--ws-surface)] border border-[var(--ws-border)]">
        <button
          type="button"
          onClick={() => setPaletteOpen((open) => !open)}
          aria-expanded={paletteOpen}
          className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ws-ink)]">
            <Palette className="w-3.5 h-3.5 text-[#4285F4]" />
            Color Palette
            <span className="font-mono-num text-[10px] font-bold text-[var(--ws-muted)]">
              {BRAND_KIT_PALETTE.length}
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[var(--ws-muted)] shrink-0 transition-transform ${
              paletteOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
        {paletteOpen && (
          <div className="border-t border-[var(--ws-border)] p-3.5">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
              {BRAND_KIT_PALETTE.map((swatch) => (
                <button
                  key={`palette-${swatch.hex}`}
                  type="button"
                  onClick={() => handleCopyHex(swatch.hex)}
                  className="text-left border border-[var(--ws-border)] bg-white cursor-pointer overflow-hidden"
                >
                  <span
                    className="h-20 flex flex-col justify-between p-2.5"
                    style={{
                      backgroundColor: swatch.hex,
                      color: swatch.textColor,
                      borderBottom: swatch.bordered ? '1px solid #202124' : undefined,
                    }}
                  >
                    <span className="text-lg font-bold leading-none">Aa</span>
                    <span className="text-[10px] font-mono-num font-bold">{swatch.hex}</span>
                  </span>
                  <span className="block p-2.5 space-y-0.5">
                    <span className="block text-xs font-semibold text-[var(--ws-ink)]">
                      {swatch.name}
                    </span>
                    <span className="block text-[11px] leading-relaxed text-[var(--ws-muted)]">
                      {swatch.role}
                    </span>
                    {PALETTE_USAGE_NOTES[swatch.hex] && (
                      <span className="block text-[11px] leading-relaxed text-[#1B4332]">
                        {PALETTE_USAGE_NOTES[swatch.hex]}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 pt-0.5 font-mono-num text-[10px] font-bold text-[var(--ws-muted)]">
                      {copiedHex === swatch.hex ? (
                        <Check className="w-3 h-3 text-[#34A853]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {swatch.hex}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION C — Live Interactive Button & Component Kit Spec */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ws-ink)]">
            Section C · Flat 0px Button &amp; Component Kit
          </h2>
          <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
            border-radius: 0px · box-shadow: none
          </span>
        </div>

        <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]">
          {/* Action Button Specimens */}
          <div className="p-4 space-y-2.5">
            <div className="text-[11px] font-semibold text-[var(--ws-muted)]">
              Action Buttons (min-h-[38px], 0px square corners)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onToast('Primary CTA (#4285F4) clicked.')}
                className="min-h-[38px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Primary CTA (#4285F4)
              </button>
              <button
                type="button"
                onClick={() => onToast('Secondary Outline (#DADCE0) clicked.')}
                className="min-h-[38px] px-3.5 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Secondary Outline
              </button>
              <button
                type="button"
                onClick={() => onToast('High-Contrast Dark (#202124) clicked.')}
                className="min-h-[38px] px-3.5 bg-[#202124] text-white border border-[#202124] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Dark Action (#202124)
              </button>
              <button
                type="button"
                onClick={() => onToast('Success / Pro (#34A853) clicked.')}
                className="min-h-[38px] px-3.5 bg-[#34A853] text-white border border-[#34A853] text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Success / Pro (#34A853)
              </button>
              <button
                type="button"
                onClick={() => onToast('Danger / Admin (#EA4335) clicked.')}
                className="min-h-[38px] px-3.5 bg-[#EA4335] hover:bg-[#C5221F] text-white border border-[#EA4335] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Danger (#EA4335)
              </button>
              <span className="min-h-[38px] px-3 inline-flex items-center bg-[#FBBC05] text-[#202124] border border-[#FBBC05] text-xs font-bold font-mono-num">
                PASS (#FBBC05)
              </span>
            </div>
          </div>

          {/* Interactive Segmented Control + Active 3px Tab Bar Specimen */}
          <div className="p-4 duo-split-grid">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[var(--ws-muted)]">
                Segmented Control (Zero Gap, Shared #DADCE0 Border)
              </div>
              <div className="inline-flex border border-[#DADCE0] divide-x divide-[#DADCE0]">
                {(
                  [
                    { id: 'a', label: 'Single (390px)' },
                    { id: 'b', label: 'Duo (780px)' },
                    { id: 'c', label: '3-Pane' },
                  ] as const
                ).map((opt) => {
                  const active = demoSegment === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDemoSegment(opt.id)}
                      className="min-h-[36px] px-3 text-xs font-semibold whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active ? '#4285F4' : '#FFFFFF',
                        color: active ? '#FFFFFF' : '#5F6368',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[var(--ws-muted)]">
                Bottom Tab Bar (3px Flush Indicator &amp; Square Red Badge)
              </div>
              <div className="grid grid-cols-4 border border-[#DADCE0] bg-white">
                {(
                  [
                    { id: 'notes', label: 'Notes', Icon: StickyNote },
                    { id: 'focus', label: 'Focus', Icon: Maximize2 },
                    { id: 'themes', label: 'Themes', Icon: Palette },
                    { id: 'backup', label: 'Backup', Icon: ShieldCheck, count: '3' },
                  ] as const
                ).map((tab) => {
                  const active = demoNavTab === tab.id;
                  const Icon = tab.Icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDemoNavTab(tab.id)}
                      className="relative min-h-[52px] flex flex-col items-center justify-center gap-1 cursor-pointer"
                      style={{
                        color: active ? '#4285F4' : '#5F6368',
                        backgroundColor: active ? 'rgba(66, 133, 244, 0.05)' : '#FFFFFF',
                      }}
                    >
                      {active && (
                        <span className="absolute top-0 left-0 right-0 h-[3px] bg-[#4285F4]" />
                      )}
                      <span className="relative inline-flex">
                        <Icon className="w-4 h-4" />
                        {'count' in tab && tab.count && (
                          <span className="absolute -top-1.5 -right-3 bg-[#EA4335] text-white font-mono-num text-[9px] font-bold px-1 leading-[13px]">
                            {tab.count}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-semibold">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION D — Captured Screen Gallery (Material Showcase) */}
      <section className="space-y-3">
        <div className="bg-[var(--ws-surface)] border border-[var(--ws-border)] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ws-ink)]">
              Section D · Captured Screen Gallery (V1 Archive vs. V2 Current)
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ws-muted)]">
              Inspect every core PinNote screen across both visual generations and viewport modes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Version Filter */}
            <div
              role="group"
              aria-label="Filter gallery by version"
              className="flex border border-[#DADCE0] divide-x divide-[#DADCE0]"
            >
              {(
                [
                  { id: 'all', label: 'All Screens' },
                  { id: 'v1', label: 'V1 Archive' },
                  { id: 'v2', label: 'V2 Current' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGalleryFilter(f.id)}
                  className="h-[34px] px-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: galleryFilter === f.id ? '#4285F4' : '#FFFFFF',
                    color: galleryFilter === f.id ? '#FFFFFF' : '#5F6368',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

          </div>
        </div>

        {/* Screen Comparison Cards */}
        <div className="space-y-4">
          {GALLERY_SCREENS.map((screen) => (
            <article
              key={screen.id}
              className="bg-[var(--ws-surface)] border border-[var(--ws-border)] divide-y divide-[var(--ws-border)]"
            >
              <div className="px-4 py-2.5 bg-[var(--ws-canvas)] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[var(--ws-ink)]">{screen.title}</h3>
              </div>

              <div
                className={
                  galleryFilter === 'all' ? 'p-4 duo-split-grid' : 'p-4 max-w-[460px] mx-auto'
                }
              >
                {(galleryFilter === 'all' || galleryFilter === 'v1') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#1B4332] text-white">
                        V1 LEGACY
                      </span>
                      <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
                        Forest + Soft Pink
                      </span>
                    </div>
                    <BrandScreenPreview
                      screenId={screen.id}
                      version="v1"
                      viewport={previewViewport}
                      locale={locale}
                    />
                    <p className="text-[11px] text-[var(--ws-muted)] leading-snug">
                      {screen.v1Summary}
                    </p>
                  </div>
                )}

                {(galleryFilter === 'all' || galleryFilter === 'v2') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#4285F4] text-white">
                        V2 CURRENT
                      </span>
                      <span className="text-[11px] font-mono-num text-[var(--ws-muted)]">
                        PinNote 4-Color Flat
                      </span>
                    </div>
                    <BrandScreenPreview
                      screenId={screen.id}
                      version="v2"
                      viewport={previewViewport}
                      locale={locale}
                    />
                    <p className="text-[11px] text-[var(--ws-muted)] leading-snug">
                      {screen.v2Summary}
                    </p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>

        {/* Stakeholder Brand Kit Download Bar */}
        <div className="bg-[var(--ws-surface)] border border-[#202124] p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[var(--ws-ink)]">
              {brandingKit.exportHeadline}
            </div>
            <p className="text-[11px] text-[var(--ws-muted)]">
              {brandingKit.exportDescription}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportBrandKitMd}
              className="min-h-[38px] px-3.5 bg-[#34A853] hover:bg-[#2B8A44] text-white border border-[#34A853] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Download Summary (.md)
            </button>
            <button
              type="button"
              onClick={handleExportTokensJson}
              className="min-h-[38px] px-3.5 bg-[#202124] text-white border border-[#202124] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Download Tokens (.json)
            </button>
          </div>
        </div>
      </section>

      {/* SECTION L — Overall Project Layout Architecture (PRM-158) */}
      <SectionPanel
        eyebrow={pick('KIẾN TRÚC BỐ CỤC · /layout-architecture', 'LAYOUT ARCHITECTURE · /layout-architecture')}
        eyebrowTone="accent"
        title={pick('Kiến trúc Bố cục Toàn Dự án', 'Overall Project Layout Architecture')}
        titleId="branding-layout-title"
        className="border-[#202124]"
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[var(--ws-muted)] max-w-[72ch]">
            {pick(
              'Một ngữ pháp không gian dùng chung cho mọi bề mặt shday.app, trích từ hệ bố cục của /pet-club: khung chứa thống nhất, nhịp khoảng cách 20px giữa các vùng, đường kẻ tóc 1px, chiều cao đặt chỗ cố định để CLS bằng 0. Màu sắc không thuộc hệ này — mỗi trang giữ nguyên bảng màu, biến giao diện và màu trạng thái riêng của mình.',
              'One shared spatial grammar for every shday.app surface, extracted from the /pet-club layout system: a unified container, a 20px cadence between zones, 1px hairline rules, and fixed reserved heights for CLS = 0. Color is not part of this system — every page keeps its own palette, theme variables, and status colors.',
            )}
          </p>

          {/* Spatial spec — values read live from SITE_LAYOUT_TOKENS (no drift) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              {
                label: pick('Khung chứa thống nhất', 'Unified container'),
                value: `${SITE_LAYOUT_TOKENS.containerMaxPx}px`,
                note: pick('Căn giữa, tràn đủ chiều rộng dưới mức này', 'Centered, full-width below this cap'),
              },
              {
                label: pick('Lề trang ngang', 'Horizontal gutters'),
                value: `${SITE_LAYOUT_TOKENS.gutterMobilePx}px → ${SITE_LAYOUT_TOKENS.gutterDesktopPx}px`,
                note: pick('Điện thoại đơn → màn hình rộng', 'Single phone → wide screens'),
              },
              {
                label: pick('Nhịp vùng dọc', 'Vertical zone cadence'),
                value: `${SITE_LAYOUT_TOKENS.sectionGapPx}px`,
                note: pick('Khoảng cách chuẩn giữa các vùng trang', 'Standard gap between page zones'),
              },
              {
                label: pick('Điểm ngắt hiển thị', 'Responsive breakpoints'),
                value: `${SITE_LAYOUT_TOKENS.breakpointsPx.singlePhone}px · ${SITE_LAYOUT_TOKENS.breakpointsPx.iphoneDuo}px · ${SITE_LAYOUT_TOKENS.breakpointsPx.desktop}px · ${SITE_LAYOUT_TOKENS.breakpointsPx.wideDesktop}px`,
                note: pick('Đơn · Duo tách đôi · Desktop · Rộng', 'Single · Duo split · Desktop · Wide'),
              },
              {
                label: pick('Đường kẻ và bo góc', 'Hairlines and corners'),
                value: `${SITE_LAYOUT_TOKENS.hairlinePx}px · 0px · none`,
                note: pick('Kẻ tóc 1px, bo góc 0px, không đổ bóng', '1px hairline, 0px corners, no shadow'),
              },
              {
                label: pick('Chiều cao đặt chỗ CLS', 'Reserved CLS heights'),
                value: `${SITE_LAYOUT_TOKENS.heroActionMinHeightPx}px · ${SITE_LAYOUT_TOKENS.statCellMinHeightPx}px · ${SITE_LAYOUT_TOKENS.passActionMinHeightPx}px`,
                note: pick('Hành động hero · ô thống kê · hàng hành động', 'Hero action · stat cell · action rail'),
              },
            ].map((row) => (
              <div key={row.label} className="border border-[var(--ws-border)] bg-[var(--ws-canvas)] px-3 py-2.5 min-h-[64px]">
                <span className="block text-[10px] font-semibold text-[var(--ws-muted)]">{row.label}</span>
                <strong className="block text-sm font-bold text-[var(--ws-ink)] font-mono-num">{row.value}</strong>
                <span className="block text-[11px] text-[var(--ws-muted)]">{row.note}</span>
              </div>
            ))}
          </div>

          {/* Zoning wireframe — fixed-height grid of bordered zones, zero images */}
          <div>
            <p className="text-[10px] font-bold tracking-wide uppercase text-[var(--ws-muted)]">
              {pick('Sơ đồ phân vùng trang', 'Page zoning diagram')}
            </p>
            <div
              className="mt-2 h-[320px] border border-[var(--ws-ink)] bg-[var(--ws-canvas)] p-3 grid grid-rows-[36px_56px_1fr_40px_40px_28px] gap-[6px]"
              role="img"
              aria-label={pick('Sơ đồ phân vùng: thanh đầu, vùng chính, lưới hai cột, bảng mở rộng, hàng hành động và chân trang', 'Zoning diagram: header bar, hero zone, two-column grid, disclosure panel, action rail, and footer')}
            >
              <div className="border border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                {pick('Thanh đầu trang cố định', 'Fixed header bar')}
              </div>
              <div className="border border-[var(--ws-ink)] bg-[var(--ws-surface)] flex items-center justify-between gap-2 px-2">
                <span className="font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">{pick('Vùng chính', 'Hero zone')}</span>
                <span className="font-mono-num text-[10px] text-[var(--ws-muted)]">62ch</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[6px] min-h-0">
                <div className="border border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                  {pick('Cột chính', 'Primary rail')}
                </div>
                <div className="border border-[var(--ws-border)] bg-[var(--ws-surface)] hidden sm:flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                  {pick('Cột phụ', 'Secondary rail')}
                </div>
              </div>
              <div className="border border-dashed border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                {pick('Bảng mở rộng dần', 'Progressive disclosure')}
              </div>
              <div className="border border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                {pick('Hàng hành động', 'Action rail')}
              </div>
              <div className="border border-[var(--ws-border)] bg-[var(--ws-canvas)] flex items-center px-2 font-mono-num text-[10px] font-bold uppercase text-[var(--ws-muted)]">
                {pick('Chân trang', 'Footer')}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[var(--ws-muted)] max-w-[72ch]">
            {pick(
              'Nguyên tắc tách Layout khỏi Màu: hệ thống bố cục chỉ sở hữu kích thước, khoảng cách, lưới và chiều cao đặt chỗ; màu sắc luôn thuộc về bề mặt. Nhờ vậy /pet-club, /pricing, /checkout, /blog, /user-guide, /word-break và trang chủ dùng chung một nhịp không gian mà không trang nào bị nhuộm màu của trang khác.',
              'The Layout vs Color separation principle: the layout system owns only dimensions, spacing, grids, and reserved heights; color always belongs to the surface. That is why /pet-club, /pricing, /checkout, /blog, /user-guide, /word-break, and the home page share one spatial rhythm without any page being repainted by another.',
            )}
          </p>

          <ul className="divide-y divide-[var(--ws-border)] border border-[var(--ws-border)]">
            {[
              { route: '/pet-club', status: pick('Nguồn kiến trúc', 'Layout source') },
              { route: '/', status: pick('Đã áp dụng khung chứa', 'Container adopted') },
              { route: '/branding-identity', status: pick('Đã áp dụng + tài liệu này', 'Adopted + this documentation') },
              { route: '/pricing · /checkout · /blog · /user-guide · /word-break', status: pick('Chuyển tiếp từng đợt qua primitives', 'Migrating in batches via primitives') },
            ].map((row) => (
              <li key={row.route} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="font-mono-num text-[11px] font-bold text-[var(--ws-ink)]">{row.route}</span>
                <span className="text-[11px] font-semibold text-[var(--ws-muted)]">{row.status}</span>
              </li>
            ))}
          </ul>
        </div>
      </SectionPanel>

      {/* SECTION M — Monetization Blueprint: public edition of money.md (#monetization-blueprint) */}
      <MonetizationBlueprintSection locale={locale} onOpenPricing={onOpenPricing} />

      {/* SECTION E — Editable Brand Story & Visual Guidelines Posts (Managed in Admin Studio) */}
      {publishedBrandPosts.length > 0 && (
        <section aria-label="Brand Story and Guidelines" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[var(--ws-ink)]">
              Brand Story &amp; Guidelines Posts
            </h2>
            <span className="font-mono-num text-[10px] text-[var(--ws-muted)]">
              Updated {brandingKit.updatedAt}
            </span>
          </div>
          <div className="space-y-3">
            {publishedBrandPosts.map((post) => (
              <article
                key={post.id}
                className="bg-white border border-[#DADCE0] p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num text-[#5F6368]">
                  <span className="font-bold text-[#34A853]">{post.category.toUpperCase()}</span>
                  <span>{post.updatedAt}</span>
                </div>
                <h3 className="m-0 text-sm font-bold text-[#202124]">{post.title}</h3>
                <p className="m-0 text-xs text-[#5F6368]">{post.summary}</p>
                <div className="pt-2 border-t border-[#DADCE0] text-xs text-[#202124]">
                  <MarkdownRenderer content={post.bodyMarkdown} compact />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* SECTION D — Notices & Press Releases (Anchored #notices at bottom of /branding-identity) */}
      <section
        id="notices"
        ref={noticesSectionRef}
        aria-label="Notices and Press Releases"
        className="pt-5 border-t border-[#DADCE0] space-y-3 scroll-mt-24"
      >
        <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#FBBC05] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#4285F4]" />
              <h2 className="text-sm font-bold tracking-tight text-[#202124]">
                Notices &amp; Press Releases
              </h2>
              <span className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-bold text-[#5F6368]">
                #notices
              </span>
            </div>
            <p className="text-xs text-[#5F6368]">
              Official press releases and notices from the PinNote team
            </p>
          </div>

          {/* Filter Tabs: All | Press Releases | General Notices */}
          <div
            role="tablist"
            aria-label="Filter notices and press releases"
            className="flex border border-[#DADCE0] divide-x divide-[#DADCE0] self-start sm:self-auto"
          >
            {(
              [
                { id: 'all', label: `All (${publishedNotices.length})` },
                {
                  id: 'press',
                  label: `Press Releases (${publishedNotices.filter((n) => n.category === 'press').length})`,
                },
                {
                  id: 'general',
                  label: `General Notices (${
                    publishedNotices.filter((n) => n.category !== 'press').length
                  })`,
                },
              ] as const
            ).map((tab) => {
              const active = noticeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setNoticeFilter(tab.id)}
                  className="min-h-[34px] px-2.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? '#4285F4' : '#FFFFFF',
                    color: active ? '#FFFFFF' : '#5F6368',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Announcements List */}
        {filteredNotices.length === 0 ? (
          <div className="bg-white border border-[#DADCE0] p-5 text-center text-xs text-[#5F6368]">
            No announcements in this category yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotices.map((notice) => {
              const isPress = notice.category === 'press';
              const isUrgent = notice.category === 'urgent';
              const isFlashing = flashingId === notice.id;

              const accentColor = isPress ? '#FBBC05' : isUrgent ? '#EA4335' : '#4285F4';
              const badgeLabel = isPress
                ? 'PRESS RELEASE'
                : isUrgent
                  ? 'SYSTEM ALERT'
                  : 'ADMIN NOTICE';
              const badgeText = isPress ? '#202124' : '#FFFFFF';

              return (
                <article
                  key={notice.id}
                  ref={(el) => {
                    noticeCardRefs.current[notice.id] = el;
                  }}
                  className="bg-white p-4 space-y-2.5 transition-colors duration-300"
                  style={{
                    border: isFlashing ? '2px solid #4285F4' : '1px solid #DADCE0',
                    backgroundColor: isFlashing ? 'rgba(66, 133, 244, 0.05)' : '#FFFFFF',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase"
                        style={{ backgroundColor: accentColor, color: badgeText }}
                      >
                        {badgeLabel}
                      </span>
                      {notice.pinnedToHeader && (
                        <span className="font-mono-num text-[10px] font-bold text-[#137333]">
                          · PINNED IN HEADER
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-[#5F6368]">
                        {notice.author}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[#5F6368]">
                      <Calendar className="w-3 h-3" />
                      <span>{notice.publishDate}</span>
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[#202124] leading-snug">
                    {notice.headline}
                  </h3>
                  {notice.subtitle && (
                    <div className="text-xs font-medium text-[#5F6368]">{notice.subtitle}</div>
                  )}

                  {notice.markdownEnabled || notice.category === 'press' ? (
                    <div className="text-xs text-[#5F6368] leading-relaxed">
                      <MarkdownRenderer content={notice.body} compact />
                    </div>
                  ) : (
                    <p className="text-xs text-[#5F6368] leading-relaxed whitespace-pre-line">
                      {notice.body}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
