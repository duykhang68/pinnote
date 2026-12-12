import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Home, Link2 } from 'lucide-react';
import type { NavTab } from '../types/notes';
import { PUBLIC_TEMPLATES } from '../data/seoContent';
import { BILINGUAL_USER_GUIDES } from '../data/bilingualUserGuides';
import type { UserGuideRoleId } from '../types/userGuide';

export interface BreadcrumbMenuItem {
  vi: string;
  en: string;
  active?: boolean;
  onClick: () => void;
}

export interface BreadcrumbSegment {
  key: string;
  vi: string;
  en: string;
  onClick?: () => void;
  menuItems?: BreadcrumbMenuItem[];
}

export interface SmartBreadcrumbProps {
  activeTab: NavTab;
  /** Canonical pathname of the active route (used for generic fallback labels). */
  pathname?: string | null;
  slug: string | null;
  folderName: string | null;
  noteTitle: string | null;
  folders: readonly { id: string; name: string }[];
  activeFolderId: string;
  onSelectFolder: (folderId: string) => void;
  miniGameMode: 'wordbreak' | 'labubu';
  onSelectMiniGame: (mode: 'wordbreak' | 'labubu') => void;
  canLabubu: boolean;
  blogPostTitle: { vi: string; en: string } | null;
  adminSegment: { vi: string; en: string } | null;
  onNavigate: (tab: NavTab, slug?: string | null) => void;
  /** Copies the exact current sub-route URL (VI-first confirmation toast lives in App). */
  onCopyCurrentLink?: () => void;
}

const GUIDE_SECTION_LABELS: Record<string, { vi: string; en: string }> = {
  templates: { vi: 'Mẫu ghi chú', en: 'Templates' },
  guides: { vi: 'Hướng dẫn', en: 'Guides' },
  features: { vi: 'Tính năng', en: 'Features' },
  extension: { vi: 'Tiện ích Chrome', en: 'Chrome Extension' },
};

const ROLE_KEYS: readonly UserGuideRoleId[] = ['admin', 'paid', 'free', 'guest'];

/**
 * PRM-233: generic fallback label for routes without an explicit tab case.
 * Derives the readable name from the route slug or the last pathname segment,
 * so unknown tabs never inherit the Notes folder/note trail.
 */
function humanizeRouteLabel(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const last = raw.split('/').filter(Boolean).pop();
  if (!last) return null;
  const decoded = (() => {
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  })();
  const cleaned = decoded.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Smart Breadcrumb — a fixed-height (40px, CLS = 0) hierarchical trail rendered
 * under the app header on every route for every role. Labels are paired
 * Vietnamese (primary, on top) over smaller English (muted, underneath).
 * On narrow phones the middle segments collapse into an interactive "…"
 * pill; at >=640px (780px Duo / desktop) the full trail is shown.
 * Segments with siblings (folders, templates, guide roles, mini-games)
 * open a flat 0px jump menu on click.
 */
export const SmartBreadcrumb: React.FC<SmartBreadcrumbProps> = ({
  activeTab,
  pathname,
  slug,
  folderName,
  noteTitle,
  folders,
  activeFolderId,
  onSelectFolder,
  miniGameMode,
  onSelectMiniGame,
  canLabubu,
  blogPostTitle,
  adminSegment,
  onNavigate,
  onCopyCurrentLink,
}) => {
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const segments = useMemo<BreadcrumbSegment[]>(() => {
    const home: BreadcrumbSegment = {
      key: 'home',
      vi: 'Trang chủ',
      en: 'Home',
      // Home = the PinNote workspace (/pinnote); `/` 301s there.
      onClick: () => onNavigate('notes'),
    };
    const seg = (key: string, vi: string, en: string, onClick?: () => void, menuItems?: BreadcrumbMenuItem[]): BreadcrumbSegment => ({
      key,
      vi,
      en,
      onClick,
      menuItems,
    });

    switch (activeTab) {
      case 'templates': {
        const template = slug ? PUBLIC_TEMPLATES.find((t) => t.slug === slug) : undefined;
        const list: BreadcrumbSegment[] = [
          home,
          seg('templates', 'Mẫu ghi chú', 'Templates', () => onNavigate('templates'), [
            ...PUBLIC_TEMPLATES.map((t) => ({
              vi: t.title,
              en: t.title,
              active: t.slug === slug,
              onClick: () => onNavigate('templates', t.slug),
            })),
            {
              vi: 'Tất cả mẫu',
              en: 'All templates',
              active: !slug,
              onClick: () => onNavigate('templates'),
            },
          ]),
        ];
        if (template) list.push(seg('template-current', template.title, template.title));
        return list;
      }
      case 'guides':
      case 'features':
      case 'extension': {
        const sectionMenu: BreadcrumbMenuItem[] = (Object.keys(GUIDE_SECTION_LABELS) as Array<keyof typeof GUIDE_SECTION_LABELS>).map(
          (key) => ({
            ...GUIDE_SECTION_LABELS[key],
            active: key === activeTab,
            onClick: () => onNavigate(key as NavTab),
          })
        );
        const current = GUIDE_SECTION_LABELS[activeTab] ?? { vi: 'Khám phá', en: 'Discovery' };
        return [home, seg(`discovery-${activeTab}`, current.vi, current.en, undefined, sectionMenu)];
      }
      case 'extension-welcome':
        return [
          home,
          seg('extension', 'Tiện ích Chrome', 'Chrome Extension', () => onNavigate('extension')),
          seg('extension-welcome', 'Chào mừng', 'Welcome'),
        ];
      case 'user-guide': {
        const role =
          slug && (ROLE_KEYS as readonly string[]).includes(slug)
            ? BILINGUAL_USER_GUIDES[slug as UserGuideRoleId]
            : null;
        const list: BreadcrumbSegment[] = [
          home,
          seg('user-guide', 'Hướng dẫn sử dụng', 'User Guide', () => onNavigate('user-guide'), [
            ...ROLE_KEYS.map((roleId) => ({
              vi: BILINGUAL_USER_GUIDES[roleId].shortLabel.vi,
              en: BILINGUAL_USER_GUIDES[roleId].shortLabel.en,
              active: slug === roleId,
              onClick: () => onNavigate('user-guide', roleId),
            })),
          ]),
        ];
        if (role) list.push(seg('user-guide-role', role.shortLabel.vi, role.shortLabel.en));
        return list;
      }
      case 'blog': {
        const list: BreadcrumbSegment[] = [
          home,
          seg('blog', 'Nhật ký kỹ thuật', 'Tech Blog', () => onNavigate('blog')),
        ];
        if (slug && blogPostTitle) list.push(seg('blog-post', blogPostTitle.vi, blogPostTitle.en));
        else if (slug) {
          const label = humanizeRouteLabel(slug) ?? slug;
          list.push(seg('blog-post', label, label));
        }
        return list;
      }
      case 'home':
        return [seg('home', 'Trang chủ', 'Home')];
      case 'pro':
        return [home, seg('pricing', 'Bảng giá', 'Pricing')];
      case 'branding':
        return [home, seg('branding', 'Nhận diện thương hiệu', 'Brand Identity')];
      case 'pet-club':
        return [home, seg('pet-club', 'Labubu & Pikachu Club', 'Labubu & Pikachu Club')];
      case 'inner-peace':
        return [home, seg('inner-peace', 'Inner Peace', 'Inner Peace')];
      case 'changelog':
        return [home, seg('changelog', 'Nhật ký cập nhật', 'Changelog')];
      case 'api':
        return [home, seg('api', 'API lập trình viên', 'Developer API')];
      case 'auth':
        return [home, seg('auth', 'Đăng nhập', 'Sign In')];
      case 'admin': {
        const list: BreadcrumbSegment[] = [
          home,
          seg('admin', 'Admin Zone', 'Admin Zone', adminSegment ? () => onNavigate('admin') : undefined),
        ];
        if (adminSegment) list.push(seg('admin-sub', adminSegment.vi, adminSegment.en));
        return list;
      }
      case 'game': {
        const items: BreadcrumbMenuItem[] = [
          {
            vi: 'Giải đố chữ',
            en: 'Word Break',
            active: miniGameMode === 'wordbreak',
            onClick: () => onSelectMiniGame('wordbreak'),
          },
        ];
        if (canLabubu) {
          items.push({
            vi: 'Giải cứu thú',
            en: 'Animal Rescue',
            active: miniGameMode === 'labubu',
            onClick: () => onSelectMiniGame('labubu'),
          });
        }
        return [
          home,
          seg(
            'games',
            'Trò chơi',
            'Games',
            undefined,
            items
          ),
          seg(
            'game-current',
            miniGameMode === 'labubu' && canLabubu ? 'Giải cứu thú' : 'Giải đố chữ',
            miniGameMode === 'labubu' && canLabubu ? 'Animal Rescue' : 'Word Break'
          ),
        ];
      }
      case 'focus':
        return [
          home,
          seg('workspace', 'Workspace', 'Workspace', () => onNavigate('notes')),
          seg('focus', 'Tập trung', 'Focus Mode'),
        ];
      case 'themes':
        return [home, seg('themes', 'Giao diện', 'Themes')];
      case 'backup':
        return [home, seg('backup', 'Sao lưu', 'Backup')];
      case 'finpocket':
        return [home, seg('finpocket', 'FinPocket', 'FinPocket')];
      case 'netlog-v2':
        return [home, seg('netlog-v2', 'HSBC Sao Kê', 'HSBC Statement')];
      case 'checkout':
        return [
          home,
          seg('pricing', 'Bảng giá', 'Pricing', () => onNavigate('pro')),
          seg('checkout', 'Thanh toán', 'Checkout'),
        ];
      case 'partner-report':
        return [home, seg('partner-report', 'Báo cáo đối tác', 'Partner Report')];
      case 'notes': {
        const list: BreadcrumbSegment[] = [home];
        if (folderName) {
          list.push(
            seg(
              'folder',
              folderName,
              folderName,
              noteTitle ? () => onNavigate('notes') : undefined,
              folders.map((f) => ({
                vi: f.name,
                en: f.name,
                active: f.id === activeFolderId,
                onClick: () => onSelectFolder(f.id),
              }))
            )
          );
        }
        if (noteTitle) list.push(seg('note-current', noteTitle, noteTitle));
        else if (!folderName) list.push(seg('workspace', 'Workspace', 'Workspace'));
        return list;
      }
      default: {
        // Unknown tab: never fall back to Notes state — label from the route.
        const label = humanizeRouteLabel(slug || pathname);
        return [home, seg('route-fallback', label ?? 'Workspace', label ?? 'Workspace')];
      }
    }
  }, [
    activeTab,
    pathname,
    slug,
    folderName,
    noteTitle,
    folders,
    activeFolderId,
    onSelectFolder,
    miniGameMode,
    canLabubu,
    blogPostTitle,
    adminSegment,
    onNavigate,
    onSelectMiniGame,
  ]);

  if (segments.length === 0) return null;

  const parentSegment = segments.length > 1 ? segments[segments.length - 2] : null;
  // Back (<) goes to the nearest clickable ancestor — e.g. Games / Discovery
  // segments are menu-only — falling back to the Home root.
  const backTarget =
    segments
      .slice(0, -1)
      .reverse()
      .find((s) => s.onClick) ?? segments[0];
  const middleSegments = segments.length > 3 ? segments.slice(1, segments.length - 2) : [];
  const renderSegment = (segment: BreadcrumbSegment, idx: number, showOnMobile: boolean) => {
    const isCurrent = idx === segments.length - 1;
    const hasMenu = Boolean(segment.menuItems && segment.menuItems.length > 0);
    const label = (
      <span className="block min-w-0">
        <span className={`block truncate text-[11px] leading-tight ${isCurrent ? 'font-bold text-[#202124]' : 'font-semibold text-[#3C4043]'}`}>
          {segment.vi}
        </span>
        <span className="block truncate text-[8.5px] font-medium leading-tight text-[#5F6368]">{segment.en}</span>
      </span>
    );
    const content = segment.onClick && !hasMenu ? (
      <button
        type="button"
        onClick={segment.onClick}
        className="flex min-h-[40px] items-center gap-0.5 px-1.5 cursor-pointer hover:bg-[#F8F9FA] min-w-0 max-w-[150px] sm:max-w-[220px]"
        aria-current={isCurrent ? 'page' : undefined}
      >
        {label}
      </button>
    ) : (
      <span
        className={`flex min-h-[40px] items-center gap-0.5 px-1.5 min-w-0 max-w-[150px] sm:max-w-[220px] ${hasMenu ? '' : ''}`}
        aria-current={isCurrent ? 'page' : undefined}
      >
        {label}
        {hasMenu && (
          <button
            type="button"
            aria-label={`Mở menu ${segment.vi} · Open ${segment.vi} menu`}
            aria-expanded={openMenuKey === segment.key}
            onClick={() => setOpenMenuKey(openMenuKey === segment.key ? null : segment.key)}
            className="shrink-0 flex items-center justify-center w-[28px] h-[40px] text-[#5F6368] hover:text-[#137333] cursor-pointer"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        )}
      </span>
    );
    return (
      <React.Fragment key={segment.key}>
        {idx > 0 && (
          <ChevronRight
            className={`w-3 h-3 shrink-0 text-[#BDC1C6] ${showOnMobile ? '' : 'hidden min-[640px]:block'}`}
            aria-hidden="true"
          />
        )}
        <li
          className={`min-w-0 ${showOnMobile ? 'flex' : 'hidden min-[640px]:flex'} items-center`}
          aria-hidden={!showOnMobile ? undefined : undefined}
        >
          {content}
        </li>
      </React.Fragment>
    );
  };

  const openSegment = segments.find((s) => s.key === openMenuKey) ?? null;
  const lastIdx = segments.length - 1;

  return (
    <nav
      aria-label="Breadcrumb"
      className="relative z-20 flex h-[40px] shrink-0 items-center gap-1 border-b border-[#DADCE0] bg-white px-2.5 sm:px-3 print:hidden"
    >
      {parentSegment && (
        <button
          type="button"
          aria-label={`Quay lại: ${backTarget.vi} · Back to ${backTarget.en}`}
          title={`Quay lại ${backTarget.vi} · Back to ${backTarget.en}`}
          onClick={() => {
            if (backTarget.onClick) backTarget.onClick();
            else onNavigate('notes');
          }}
          className="flex h-[40px] w-[32px] shrink-0 items-center justify-center text-[#5F6368] hover:text-[#137333] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      <ol className="flex min-w-0 flex-1 items-center gap-1 overflow-visible">
        {segments.map((segment, idx) => {
          const isMiddle = middleSegments.includes(segment);
          const showOnMobile = !isMiddle || idx === 0;
          return (
            <React.Fragment key={segment.key}>
              {renderSegment(segment, idx, showOnMobile)}
              {idx === 0 && middleSegments.length > 0 && (
                <li className="flex min-[640px]:hidden items-center">
                  <ChevronRight className="w-3 h-3 shrink-0 text-[#BDC1C6]" aria-hidden="true" />
                  <button
                    type="button"
                    aria-label="More trail levels"
                    aria-expanded={openMenuKey === '__ellipsis'}
                    onClick={() => setOpenMenuKey(openMenuKey === '__ellipsis' ? null : '__ellipsis')}
                    className="flex h-[40px] items-center px-1.5 font-mono-num text-[11px] font-bold text-[#5F6368] hover:text-[#137333] cursor-pointer"
                  >
                    …
                  </button>
                </li>
              )}
            </React.Fragment>
          );
        })}
      </ol>

      {onCopyCurrentLink && (
        <button
          type="button"
          aria-label="Copy this page link"
          title="Copy this page link"
          onClick={() => {
            onCopyCurrentLink();
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
          className="flex h-[40px] w-[36px] shrink-0 items-center justify-center text-[#5F6368] hover:text-[#137333] cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4 text-[#137333]" /> : <Link2 className="w-4 h-4" />}
        </button>
      )}

      <span className="hidden sm:flex shrink-0 items-center gap-1 font-mono-num text-[9px] text-[#BDC1C6]" aria-hidden="true">
        <Home className="w-3 h-3" />
        {segments.length} cấp · levels
      </span>

      {openMenuKey && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpenMenuKey(null)} aria-hidden="true" />
          <div
            role="menu"
            aria-label="Chuyển nhanh · Quick jump"
            className="absolute left-2 top-[42px] z-40 w-[248px] max-w-[calc(100vw-16px)] max-h-[320px] overflow-y-auto overscroll-contain border border-[#202124] bg-white"
          >
            {(openMenuKey === '__ellipsis' ? middleSegments : openSegment?.menuItems ?? []).map((item, i) => {
              const isSeg = 'key' in item;
              const vi = isSeg ? (item as BreadcrumbSegment).vi : (item as BreadcrumbMenuItem).vi;
              const en = isSeg ? (item as BreadcrumbSegment).en : (item as BreadcrumbMenuItem).en;
              const active = isSeg ? false : (item as BreadcrumbMenuItem).active;
              return (
                <button
                  key={`${vi}-${i}`}
                  type="button"
                  role="menuitem"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    setOpenMenuKey(null);
                    if (isSeg) (item as BreadcrumbSegment).onClick?.();
                    else (item as BreadcrumbMenuItem).onClick();
                  }}
                  className={`flex w-full min-h-[44px] items-center justify-between gap-2 px-3 text-left cursor-pointer ${active ? 'bg-[#E6F4EA]' : 'bg-white hover:bg-[#F8F9FA]'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-[#202124]">{vi}</span>
                    <span className="block truncate text-[9px] text-[#5F6368]">{en}</span>
                  </span>
                  {active && <span className="h-2 w-2 shrink-0 bg-[#137333]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </nav>
  );
};
