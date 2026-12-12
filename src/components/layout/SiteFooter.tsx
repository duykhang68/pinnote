import React from 'react';

/**
 * SiteFooter (PRM-234) — the ONE footer for every route (shday.app landing,
 * /pinnote, /focus, /backup, /word-break, /pricing, /admin…).
 *
 * Secondary navigation (templates, guides, features, extension, themes,
 * pricing, user guide, tech blog, API, changelog, brand, press) lives here
 * instead of crowding the header / bottom bar.
 *
 * CLS = 0: a fixed 12-cell grid (2 / 4 / 6 columns, 12 divides all three so
 * no row is ever partial) with locked 36px cells
 * and truncating labels, so the footer height depends only on the
 * breakpoint — never on locale, label length or hydration. Flat: 0px
 * radius, no shadow, hairline grid borders.
 */

export type SiteFooterTab =
  | 'templates'
  | 'guides'
  | 'features'
  | 'extension'
  | 'themes'
  | 'pro'
  | 'user-guide'
  | 'blog'
  | 'api'
  | 'changelog'
  | 'branding';

interface SiteFooterProps {
  locale: 'vi' | 'en';
  version: string;
  changelogCount: number;
  onNavigate: (tab: SiteFooterTab) => void;
  onOpenPress: () => void;
}

/** Brand + domain line (proper nouns, identical in every locale). */
const COPYRIGHT_LINE = '© 2026 shday.app';

type FooterLink = {
  key: string;
  vi: string;
  en: string;
  onClick: () => void;
  tone?: 'blue' | 'green';
};

export const SiteFooter: React.FC<SiteFooterProps> = ({ locale, version, changelogCount, onNavigate, onOpenPress }) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const links: FooterLink[] = [
    { key: 'templates', vi: 'Mẫu ghi chú', en: 'Templates', onClick: () => onNavigate('templates') },
    { key: 'guides', vi: 'Hướng dẫn', en: 'Guides', onClick: () => onNavigate('guides') },
    { key: 'features', vi: 'Tính năng', en: 'Features', onClick: () => onNavigate('features') },
    { key: 'extension', vi: 'Tiện ích Chrome', en: 'Chrome Extension', onClick: () => onNavigate('extension') },
    { key: 'themes', vi: 'Giao diện', en: 'Themes', onClick: () => onNavigate('themes') },
    { key: 'pro', vi: 'Bảng giá', en: 'Pricing', onClick: () => onNavigate('pro'), tone: 'blue' },
    { key: 'user-guide', vi: 'Hướng dẫn sử dụng', en: 'User Guide', onClick: () => onNavigate('user-guide'), tone: 'green' },
    { key: 'blog', vi: 'Nhật ký kỹ thuật', en: 'Tech Blog', onClick: () => onNavigate('blog'), tone: 'green' },
    { key: 'api', vi: 'API lập trình viên', en: 'Developer API', onClick: () => onNavigate('api') },
    { key: 'changelog', vi: 'Nhật ký cập nhật', en: 'Changelog', onClick: () => onNavigate('changelog'), tone: 'blue' },
    { key: 'branding', vi: 'Nhận diện thương hiệu', en: 'Brand', onClick: () => onNavigate('branding') },
    { key: 'press', vi: 'Thông cáo báo chí', en: 'Press', onClick: onOpenPress },
  ];
  const toneClass = (tone?: FooterLink['tone']) =>
    tone === 'blue' ? 'text-[#4285F4]' : tone === 'green' ? 'text-[#137333]' : 'text-[#5F6368]';

  return (
    <footer className="shrink-0 border-t border-[#DADCE0] bg-[#F8F9FA] text-[11px] print:hidden">
      <nav
        aria-label={pick('Liên kết phụ', 'Secondary links')}
        className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-[#DADCE0] border-b border-[#DADCE0]"
      >
        {links.map((link) => {
          const label = pick(link.vi, link.en);
          return (
            <button
              key={link.key}
              type="button"
              onClick={link.onClick}
              title={label}
              className={`h-[36px] min-w-0 px-3 flex items-center gap-1 bg-[#F8F9FA] hover:bg-white font-semibold text-left cursor-pointer ${toneClass(link.tone)}`}
              style={{ borderRadius: 0, boxShadow: 'none' }}
            >
              <span className="truncate">{label}</span>
              {link.key === 'changelog' && (
                <span className="shrink-0 inline-block min-w-[3ch] text-right font-mono-num tabular-nums">
                  {changelogCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="h-[32px] px-3 flex items-center justify-between gap-2 text-[#5F6368]">
        <span className="font-mono-num font-bold text-[#202124] truncate">PinNote · {version}</span>
        <span className="font-mono-num shrink-0">{COPYRIGHT_LINE}</span>
      </div>
    </footer>
  );
};
