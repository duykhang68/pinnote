import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Chrome,
  ChevronDown,
  Crown,
  Download,
  FileText,
  Globe,
  Layers,
  List,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
} from 'lucide-react';
import {
  LOCALE_COPY,
  PUBLIC_GUIDES,
  PUBLIC_TEMPLATES,
  SEO_FAQS,
  type PublicTemplateItem,
  type SupportedLocale,
  type TemplateCategory,
} from '../data/seoContent';
import { MarkdownRenderer } from './MarkdownRenderer';
import { slugifyHeading, smartJumpToId, useSmartJumpExpand } from '../lib/smartJump';

export type DiscoverySection = 'templates' | 'guides' | 'features' | 'extension';

interface PublicDiscoveryViewProps {
  section: DiscoverySection;
  slug: string | null;
  locale: SupportedLocale;
  canInstallPWA: boolean;
  isIOS: boolean;
  onNavigateDiscovery: (section: DiscoverySection, slug?: string | null) => void;
  onUseTemplate: (template: PublicTemplateItem) => void;
  onOpenApp: () => void;
  onOpenPricing: () => void;
  onOpenExtensionWelcome: () => void;
  onInstallPWA: () => void;
  onShowIOSModal: () => void;
  partnerAdSlot?: React.ReactNode;
}

const CATEGORIES: Array<'All' | TemplateCategory> = [
  'All',
  'Productivity',
  'Remote & Expat VN',
  'Engineering',
  'Chrome Capture',
];

export const PublicDiscoveryView: React.FC<PublicDiscoveryViewProps> = ({
  section,
  slug,
  locale,
  canInstallPWA,
  isIOS,
  onNavigateDiscovery,
  onUseTemplate,
  onOpenApp,
  onOpenPricing,
  onOpenExtensionWelcome,
  onInstallPWA,
  onShowIOSModal,
  partnerAdSlot,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | TemplateCategory>('All');
  const [faqSectionOpen, setFaqSectionOpen] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const [guideTocOpen, setGuideTocOpen] = useState(false);
  const faqSectionRef = useRef<HTMLElement | null>(null);
  const guideTocRef = useRef<HTMLElement | null>(null);
  const copy = LOCALE_COPY[locale];
  const pick = (text: { vi: string; en: string }) => (locale === 'en' ? text.en : text.vi);

  useSmartJumpExpand('discovery-faq', () => setFaqSectionOpen(true), faqSectionRef);
  useSmartJumpExpand('guide-toc', () => setGuideTocOpen(true), guideTocRef);

  useEffect(() => {
    setGuideTocOpen(false);
  }, [section, slug]);

  const handleSmartInstallClick = () => {
    if (isIOS) {
      onShowIOSModal();
    } else if (canInstallPWA) {
      onInstallPWA();
    } else {
      onShowIOSModal();
    }
  };

  const activeTemplate =
    section === 'templates' && slug
      ? PUBLIC_TEMPLATES.find((t) => t.slug === slug) ?? null
      : null;

  const activeGuide =
    section === 'guides' && slug
      ? PUBLIC_GUIDES.find((g) => g.slug === slug) ?? null
      : null;

  const filteredTemplates =
    selectedCategory === 'All'
      ? PUBLIC_TEMPLATES
      : PUBLIC_TEMPLATES.filter((t) => t.category === selectedCategory);

  return (
    <div className="space-y-4">
      {/* Compact Public Discovery Sub-Navigation (Locked height, Zero CLS) */}
      <nav
        aria-label="PinNote public discovery navigation"
        className="bg-white border border-[#DADCE0] p-2 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex flex-wrap items-center border border-[#DADCE0] divide-x divide-[#DADCE0]">
          {(
            [
              { id: 'templates', label: copy.templatesNav },
              { id: 'guides', label: copy.guidesNav },
              { id: 'features', label: copy.featuresNav },
              { id: 'extension', label: copy.extensionNav },
            ] as Array<{ id: DiscoverySection; label: string }>
          ).map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateDiscovery(item.id, null)}
                aria-current={active ? 'page' : undefined}
                className="min-h-[32px] px-2.5 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? '#4285F4' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#5F6368',
                }}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenPricing}
            className="min-h-[32px] px-2.5 text-[11px] font-bold bg-white text-[#34A853] hover:bg-[#34A853]/[0.06] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copy.pricingNav}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenApp}
          className="min-h-[32px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span>{copy.openAppCta}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </nav>

      {/* ==================== 1. TEMPLATE DETAIL (/templates/[slug]) ==================== */}
      {section === 'templates' && activeTemplate && (
        <article className="space-y-4">
          <div className="bg-white border border-[#DADCE0]">
            <div
              className="h-[3px] w-full"
              style={{ backgroundColor: activeTemplate.accentColor }}
            />
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateDiscovery('templates', null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4285F4] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{pick({ vi: 'Tất cả mẫu', en: 'All Templates' })}</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <span
                    className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                    style={{
                      backgroundColor: activeTemplate.accentColor,
                      color:
                        activeTemplate.accentColor === '#FBBC05' ? '#202124' : '#FFFFFF',
                    }}
                  >
                    {activeTemplate.badge}
                  </span>
                  <span className="font-mono-num text-[10px] text-[#5F6368] uppercase">
                    {activeTemplate.category}
                  </span>
                </div>
              </div>

              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                {activeTemplate.title}
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                {activeTemplate.summary}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onUseTemplate(activeTemplate)}
                  className="min-h-[40px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{copy.useTemplateCta}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="min-h-[40px] px-4 bg-white hover:border-[#202124] text-[#202124] border border-[#DADCE0] text-xs font-bold cursor-pointer"
                >
                  {copy.openAppCta}
                </button>
              </div>
            </div>
          </div>

          {/* Live Rendered Markdown Template Preview */}
          <section className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
            <div className="px-4 py-2.5 bg-[#F8F9FA] flex items-center justify-between text-[11px]">
              <span className="font-bold text-[#202124]">
                Live Markdown Preview · Folder: {activeTemplate.folderName} / {activeTemplate.slotTitle}
              </span>
              <span className="font-mono-num text-[10px] text-[#5F6368]">
                READY FOR / COMMANDS
              </span>
            </div>
            <div className="p-4 sm:p-5">
              <MarkdownRenderer content={activeTemplate.content} />
            </div>
          </section>
        </article>
      )}

      {/* ==================== 2. PUBLIC TEMPLATE GALLERY (/templates) ==================== */}
      {section === 'templates' && !activeTemplate && (
        <div className="space-y-4">
          <header className="bg-white border border-[#DADCE0]">
            <div className="h-[3px] w-full bg-[#4285F4]" />
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
                  PUBLIC TEMPLATE GALLERY
                </span>
                <span className="font-mono-num text-[10px] text-[#5F6368]">
                  EN · iPHONE DUO · iPAD · CHROME
                </span>
              </div>
              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                Fast Markdown Scratchpad Templates for Global &amp; Expat Workflows
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                Click <strong>{copy.useTemplateCta}</strong> on any workflow to pre-fill your
                local-first PinNote workspace immediately—built for remote teams, Ho Chi Minh City
                expats, Chrome research clipping, and distraction-free daily priorities.
              </p>

              {/* Category Filter Strip */}
              <div
                role="tablist"
                aria-label="Filter templates by category"
                className="flex flex-wrap gap-1.5 pt-1"
              >
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(cat)}
                      className="min-h-[32px] px-2.5 border text-[11px] font-bold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? '#202124' : '#F8F9FA',
                        color: active ? '#FFFFFF' : '#5F6368',
                        borderColor: active ? '#202124' : '#DADCE0',
                      }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </header>

          <div className="duo-split-grid">
            {filteredTemplates.map((tpl) => (
              <article
                key={tpl.slug}
                className="bg-white border border-[#DADCE0] flex flex-col justify-between"
              >
                <div>
                  <div className="h-[3px] w-full" style={{ backgroundColor: tpl.accentColor }} />
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                        style={{
                          backgroundColor: tpl.accentColor,
                          color: tpl.accentColor === '#FBBC05' ? '#202124' : '#FFFFFF',
                        }}
                      >
                        {tpl.badge}
                      </span>
                      <span className="font-mono-num text-[10px] text-[#5F6368]">
                        {tpl.category}
                      </span>
                    </div>
                    <h2 className="m-0 text-[15px] font-bold leading-[1.35] text-[#202124]">
                      {tpl.title}
                    </h2>
                    <p className="m-0 text-xs text-[#5F6368] leading-relaxed">{tpl.summary}</p>
                  </div>
                </div>

                <div className="p-3 bg-[#F8F9FA] border-t border-[#DADCE0] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateDiscovery('templates', tpl.slug)}
                    className="min-h-[34px] px-2.5 bg-white hover:border-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-bold cursor-pointer"
                  >
                    {pick({ vi: 'Xem trước', en: 'Preview' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className="min-h-[34px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{copy.useTemplateCta}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 3. GUIDE ARTICLE (/guides/[slug]) ==================== */}
      {section === 'guides' && activeGuide && (
        <article className="space-y-4">
          <div className="bg-white border border-[#DADCE0]">
            <div className="h-[3px] w-full bg-[#34A853]" />
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateDiscovery('guides', null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4285F4] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{pick({ vi: 'Tất cả hướng dẫn', en: 'All Guides' })}</span>
                </button>
                <span className="font-mono-num text-[10px] text-[#5F6368]">
                  {activeGuide.category} · {activeGuide.readMinutes} MIN READ · {activeGuide.publishedAt}
                </span>
              </div>

              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                {activeGuide.title}
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                {activeGuide.heroSummary}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#DADCE0] p-4 sm:p-5 space-y-5">
            {activeGuide.sections.length > 0 && (
              <section
                id="guide-toc"
                ref={guideTocRef}
                className="border border-[#DADCE0] bg-[#F8F9FA]"
                aria-label={locale === 'en' ? 'Guide sections' : 'Mục lục hướng dẫn'}
              >
                <button
                  type="button"
                  onClick={() => setGuideTocOpen((prev) => !prev)}
                  aria-expanded={guideTocOpen}
                  aria-controls="guide-toc-panel"
                  className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F1F3F4] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                    <List className="w-3.5 h-3.5 text-[#34A853]" />
                    <span>
                      {locale === 'en' ? 'Table of contents' : 'Mục lục hướng dẫn'} ({activeGuide.sections.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${
                      guideTocOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {guideTocOpen && (
                  <nav
                    id="guide-toc-panel"
                    className="border-t border-[#DADCE0] bg-white px-3 py-2.5 space-y-1"
                  >
                    {activeGuide.sections.map((sec) => {
                      const secId = slugifyHeading(sec.heading);
                      return (
                        <button
                          key={secId}
                          type="button"
                          onClick={() => smartJumpToId(secId, { updateHash: true })}
                          className="block w-full text-left text-xs font-semibold text-[#202124] hover:text-[#4285F4] hover:underline py-1 cursor-pointer"
                        >
                          {sec.heading}
                        </button>
                      );
                    })}
                  </nav>
                )}
              </section>
            )}

            {activeGuide.sections.map((sec) => {
              const secId = slugifyHeading(sec.heading);
              return (
                <section key={sec.heading} id={secId} className="space-y-2">
                  <h2 className="m-0 text-[18px] font-bold leading-[1.35] text-[#202124]">
                    {sec.heading}
                  </h2>
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx} className="m-0 text-xs sm:text-[13px] leading-relaxed text-[#202124]">
                      {p}
                    </p>
                  ))}
                  {sec.bullets && (
                    <ul className="m-0 pl-4 space-y-1.5 text-xs sm:text-[13px] text-[#202124]">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {b}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}

            {/* Companion Template CTA */}
            {(() => {
              const linked = PUBLIC_TEMPLATES.find(
                (t) => t.slug === activeGuide.relatedTemplateSlug
              );
              if (!linked) return null;
              return (
                <div className="p-4 bg-[#F8F9FA] border border-[#DADCE0] border-l-[3px] border-l-[#4285F4] flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-mono-num text-[10px] font-bold text-[#4285F4]">
                      RECOMMENDED TEMPLATE
                    </div>
                    <h3 className="m-0 text-sm font-bold text-[#202124]">{linked.title}</h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUseTemplate(linked)}
                      className="min-h-[38px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer"
                    >
                      {copy.useTemplateCta}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenApp}
                      className="min-h-[38px] px-3.5 bg-white border border-[#DADCE0] text-[#202124] text-xs font-bold cursor-pointer"
                    >
                      {copy.openAppCta}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </article>
      )}

      {/* ==================== 4. GUIDES HUB (/guides) ==================== */}
      {section === 'guides' && !activeGuide && (
        <div className="space-y-4">
          <header className="bg-white border border-[#DADCE0]">
            <div className="h-[3px] w-full bg-[#34A853]" />
            <div className="p-4 sm:p-5 space-y-2">
              <span className="inline-block px-2 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
                PRODUCTIVITY GUIDES
              </span>
              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                Guides for iPhone/iPad PWAs, Chrome Capture &amp; Remote Work in Vietnam
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                Practical, zero-fluff playbooks built for international professionals, founders, and
                expats in Ho Chi Minh City and globally.
              </p>
            </div>
          </header>

          <div className="duo-split-grid">
            {PUBLIC_GUIDES.map((guide) => {
              const linked = PUBLIC_TEMPLATES.find((t) => t.slug === guide.relatedTemplateSlug);
              return (
                <article
                  key={guide.slug}
                  className="bg-white border border-[#DADCE0] flex flex-col justify-between"
                >
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 font-mono-num text-[10px] text-[#5F6368]">
                      <span className="font-bold text-[#34A853] uppercase">{guide.category}</span>
                      <span>{guide.readMinutes} MIN READ</span>
                    </div>
                    <h2 className="m-0 text-[15px] font-bold leading-[1.35] text-[#202124]">
                      {guide.title}
                    </h2>
                    <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                      {guide.heroSummary}
                    </p>
                  </div>
                  <div className="p-3 bg-[#F8F9FA] border-t border-[#DADCE0] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateDiscovery('guides', guide.slug)}
                      className="min-h-[34px] px-3 bg-[#202124] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>{pick({ vi: 'Đọc hướng dẫn', en: 'Read Guide' })}</span>
                    </button>
                    {linked && (
                      <button
                        type="button"
                        onClick={() => onUseTemplate(linked)}
                        className="min-h-[34px] px-2.5 bg-white border border-[#DADCE0] hover:border-[#4285F4] text-[#4285F4] text-[11px] font-bold cursor-pointer"
                      >
                        {copy.useTemplateCta}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== 5. iPHONE DUO & TABLET FEATURE PAGE (/features/iphone-duo-tablet) ==================== */}
      {section === 'features' && (
        <div className="space-y-4">
          <header className="bg-white border border-[#DADCE0]">
            <div className="h-[3px] w-full bg-[#4285F4]" />
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
                  iPHONE DUO (780PX) · iPAD · SINGLE PHONE (390PX)
                </span>
                <span className="font-mono-num text-[10px] font-bold text-[#34A853]">
                  CLS = 0 · OFFLINE-FIRST
                </span>
              </div>
              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                Dual-Screen Quick Notes Engineered for iPhone, iPad &amp; Large Displays
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                Write in a crisp 3-note folder on Pane 1 while comparing another folder, live Focus
                Mode, or Word Break on Pane 2. Zero border-radius bloat, zero layout shift, and
                sub-5ms offline persistence.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSmartInstallClick}
                  className="min-h-[40px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isIOS ? pick({ vi: 'Thêm vào màn hình chính iPhone / iPad', en: 'Add to iPhone / iPad Home Screen' }) : copy.installPwaCta}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateDiscovery('templates', null)}
                  className="min-h-[40px] px-4 bg-white border border-[#DADCE0] hover:border-[#202124] text-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#4285F4]" />
                  <span>{pick({ vi: 'Duyệt mẫu', en: 'Browse Templates' })}</span>
                </button>
              </div>
            </div>
          </header>

          <div className="duo-split-grid">
            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#4285F4]">
                <Tablet className="w-4 h-4" />
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  iPhone Duo (780px) &amp; iPad Split
                </h2>
              </div>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                Automatically renders a 2-column split workspace across tablets (600px–1023px),
                foldables, and desktop 780px Duo mode so two independent folders stay side-by-side.
              </p>
            </section>

            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#34A853]">
                <Smartphone className="w-4 h-4" />
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  Single Phone (390px) Zero-CLS Ergonomics
                </h2>
              </div>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                Locked 52px header and 58px bottom navigation prevent touch-target jumps on iPhone
                Safari, complete with 1-tap &ldquo;/ COMMANDS&rdquo; Markdown formatting.
              </p>
            </section>

            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#202124]">
                <Layers className="w-4 h-4" />
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  Slash Markdown + Ghost Text Preview
                </h2>
              </div>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                Type <code>/</code> for H1–H3 headings, interactive checkboxes, quotes, code blocks,
                and Split Preview—with translucent Ghost Text previews that clear on keystroke one.
              </p>
            </section>

            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[#FBBC05]">
                <Globe className="w-4 h-4" />
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  Built for Global &amp; Vietnam Remote Teams
                </h2>
              </div>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                English-first interface with Telex-safe branding and IME-friendly typing, ideal for
                expats in Ho Chi Minh City and distributed teams working across unstable cafe Wi-Fi.
              </p>
            </section>
          </div>
        </div>
      )}

      {/* ==================== 6. CHROME EXTENSION LANDING (/chrome-extension) ==================== */}
      {section === 'extension' && (
        <div className="space-y-4">
          <header className="bg-white border border-[#DADCE0]">
            <div className="h-[3px] w-full bg-[#202124]" />
            <div className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2 py-0.5 bg-[#202124] text-white font-mono-num text-[10px] font-bold inline-flex items-center gap-1">
                  <Chrome className="w-3 h-3 text-[#4285F4]" />
                  <span>{pick({ vi: 'TIỆN ÍCH CHROME · MANIFEST V3', en: 'CHROME EXTENSION · MANIFEST V3' })}</span>
                </span>
                <span className="font-mono-num text-[10px] font-bold text-[#34A853]">
                  MINIMAL PERMISSIONS: STORAGE ONLY
                </span>
              </div>
              <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
                PinNote for Chrome: 1-Second Browser Scratchpad &amp; Quick Capture
              </h1>
              <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
                Pin PinNote to your Chrome, Edge, or Brave toolbar to open your 3-note Markdown
                scratchpad over any tab with <span className="font-mono-num font-bold text-[#202124]">Alt+Shift+P</span>{' '}
                (or <span className="font-mono-num font-bold text-[#202124]">Cmd+Shift+P</span> on macOS).
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenExtensionWelcome}
                  className="min-h-[40px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Chrome className="w-4 h-4" />
                  <span>{pick({ vi: 'Mở hướng dẫn sau khi cài đặt', en: 'Open Post-Install Onboarding' })}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="min-h-[40px] px-4 bg-white border border-[#DADCE0] hover:border-[#202124] text-[#202124] text-xs font-bold cursor-pointer"
                >
                  {copy.openAppCta}
                </button>
              </div>
            </div>
          </header>

          <div className="duo-split-grid">
            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <h2 className="m-0 text-sm font-bold text-[#202124]">{pick({ vi: 'Quyền riêng tư MV3 sẵn sàng phát hành', en: 'Store-Ready MV3 Privacy' })}</h2>
              <ul className="m-0 pl-4 space-y-1.5 text-xs text-[#5F6368]">
                <li>
                  {locale === 'en' ? (
                    <>
                      Zero website-tracking or host permissions—strictly local{' '}
                      <code>storage</code> only.
                    </>
                  ) : (
                    <>
                      Không theo dõi trang web hay quyền host — chỉ lưu trữ cục bộ{' '}
                      <code>storage</code> duy nhất.
                    </>
                  )}
                </li>
                <li>
                  {locale === 'en' ? (
                    <>
                      Runs 100% offline with instant{' '}
                      <code>chrome.storage.local</code> hydration.
                    </>
                  ) : (
                    <>
                      Chạy ngoại tuyến 100% với nạp dữ liệu tức thì bằng{' '}
                      <code>chrome.storage.local</code>.
                    </>
                  )}
                </li>
                <li>
                  {pick({ vi: 'Xuất snapshot JSON mã hoá AES-256 để chuyển ghi chú sang iPhone hoặc iPad.', en: 'Export AES-256 encrypted JSON snapshots to move notes to iPhone or iPad.' })}
                </li>
              </ul>
            </section>
            <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
              <h2 className="m-0 text-sm font-bold text-[#202124]">{pick({ vi: 'Giá trị Pro & Lifetime', en: 'Value-Driven Pro & Lifetime' })}</h2>
              <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
                {pick({ vi: 'Ghi nhanh cốt lõi và lệnh gạch chéo Markdown luôn miễn phí. Nâng cấp Pro hoặc Lifetime khi bạn cần Xem trước chia đôi Chế độ Tập trung, 6 giao diện, sao lưu AES-256 và xuất PDF A4 không hình mờ.', en: 'Core quick-capture and Markdown slash commands stay free forever. Upgrade to Pro or Lifetime when you want Focus Mode Split Preview, 6 themes, AES-256 backups, and watermark-free A4 PDF export.' })}
              </p>
              <button
                type="button"
                onClick={onOpenPricing}
                className="min-h-[34px] px-3 bg-[#34A853] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{pick({ vi: 'Xem bảng giá minh bạch', en: 'View Transparent Pricing' })}</span>
              </button>
            </section>
          </div>
        </div>
      )}

      {/* ==================== SHARED STRUCTURED FAQ SECTION (Default collapsed) ==================== */}
      <section
        id="discovery-faq"
        ref={faqSectionRef}
        aria-label={locale === 'en' ? 'Frequently asked questions' : 'Câu hỏi thường gặp'}
        className="bg-white border border-[#DADCE0]"
      >
        <button
          type="button"
          onClick={() => setFaqSectionOpen((prev) => !prev)}
          aria-expanded={faqSectionOpen}
          aria-controls="discovery-faq-panel"
          className="w-full min-h-[44px] px-4 py-3 bg-[#F8F9FA] hover:bg-[#F1F3F4] flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#4285F4] shrink-0" />
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[#202124]">
              {locale === 'en' ? 'Frequently Asked Questions' : 'Câu hỏi thường gặp'}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num text-[10px] text-[#5F6368]">{SEO_FAQS.length}</span>
            <ChevronDown
              className={`w-4 h-4 text-[#5F6368] transition-transform ${
                faqSectionOpen ? 'rotate-180' : ''
              }`}
            />
          </div>
        </button>

        {faqSectionOpen && (
          <div id="discovery-faq-panel" className="border-t border-[#DADCE0] divide-y divide-[#DADCE0]">
            {SEO_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F8F9FA] transition-colors cursor-pointer"
                  >
                    <h3 className="m-0 text-xs font-bold text-[#202124]">{faq.question}</h3>
                    <ChevronDown
                      className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs text-[#5F6368] leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Paid Tier Value Strip */}
      <section className="bg-white border border-[#202124] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
              {pick({ vi: 'MIỄN PHÍ MÃI + PRO', en: 'FREE FOREVER + PRO' })}
            </span>
            <span className="text-xs font-bold text-[#202124]">
              {pick({ vi: 'Bắt đầu miễn phí ngoại tuyến. Chỉ nâng cấp khi bạn cần gói mã hoá & PDF A4 sạch.', en: 'Start free offline. Upgrade only when you need encrypted packs & clean A4 PDF.' })}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] text-[#5F6368]">
            <span className="inline-flex items-center gap-1">
              <Check className="w-3 h-3 text-[#34A853]" /> {pick({ vi: 'Thư mục cục bộ không giới hạn', en: 'Unlimited local folders' })}
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="w-3 h-3 text-[#34A853]" /> {pick({ vi: 'Pro $4/tháng theo năm', en: 'Pro $4/mo yearly' })}
            </span>
            <span className="inline-flex items-center gap-1">
              <Check className="w-3 h-3 text-[#34A853]" /> {pick({ vi: 'Lifetime $99 một lần', en: 'Lifetime $99 once' })}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPricing}
          className="min-h-[38px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
        >
          {pick({ vi: 'So sánh các gói', en: 'Compare Plans' })}
        </button>
      </section>

      {partnerAdSlot}
    </div>
  );
};
