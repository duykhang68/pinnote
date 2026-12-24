import type { NavTab } from '../types/notes';
import {
  PUBLIC_GUIDES,
  PUBLIC_TEMPLATES,
  SEO_FAQS,
  type SupportedLocale,
} from '../data/seoContent';
import { absoluteOgImageUrl, ogImageForPath, withOgVersion } from './ogImages';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  indexable: boolean;
  ogType: 'website' | 'article';
  jsonLdGraph: Record<string, unknown>[];
  image?: { url: string; width: number; height: number; alt: string };
}

export interface ParsedAppRoute {
  tab: NavTab;
  slug: string | null;
  pathname: string;
  isPrivateWorkspacePath: boolean;
}

const PRIVATE_PATH_PREFIXES = [
  '/pinnote',
  '/app',
  '/notes',
  '/settings',
  '/auth',
  '/admin',
  '/extension-welcome',
  '/partner-report',
];

export function isPrivatePath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return PRIVATE_PATH_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

// GitHub Pages sub-path (`/pinnote/` trên github.io): strip tiền tố base của
// Vite khỏi pathname trước khi khớp route nội bộ. Ở custom domain gốc
// (BASE_URL='/') hàm này là no-op, giữ nguyên hành vi cũ.
const BASE_PATH =
  typeof import.meta.env.BASE_URL === 'string' && import.meta.env.BASE_URL !== '/'
    ? import.meta.env.BASE_URL.replace(/\/$/, '')
    : '';

// Admin Zone cũ nằm ở `/admin-only/old-admin/admin` (xem worker/adminOnly.ts).
// The old Admin Zone lives at `/admin-only/old-admin/admin`.
const OLD_ADMIN = '/old-admin';
const isAdminZonePath = (path: string): boolean => /^\/admin(?:[/?#]|$)/.test(path);

export function stripBasePath(pathname: string): string {
  if (!BASE_PATH) return pathname;
  if (pathname === BASE_PATH) return '/';
  if (pathname.startsWith(`${BASE_PATH}/`)) {
    const path = pathname.slice(BASE_PATH.length);
    return path.startsWith(`${OLD_ADMIN}/`) && isAdminZonePath(path.slice(OLD_ADMIN.length)) ? path.slice(OLD_ADMIN.length) : path;
  }
  return pathname;
}

export function withBasePath(path: string): string {
  if (!BASE_PATH || !path.startsWith('/')) return path;
  return `${BASE_PATH}${isAdminZonePath(path) ? OLD_ADMIN : ''}${path}`;
}

export function parseLocationRoute(
  pathname: string,
  search: string
): ParsedAppRoute {
  const normalized = stripBasePath(pathname).replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  // Chrome Extension post-install query trigger
  if (
    params.get('source') === 'extension_install' ||
    normalized === '/extension-welcome'
  ) {
    return {
      tab: 'extension-welcome',
      slug: null,
      pathname: '/extension-welcome',
      isPrivateWorkspacePath: true,
    };
  }

  // PRM-150: `/` is the dedicated public landing page (EN-first) and the
  // Notes workspace lives at `/pinnote`. Inside the MV3 extension the root
  // surface stays the workspace (no landing page inside a popup/sidepanel).
  const isExtensionSurface =
    typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:';
  if (normalized === '/') {
    // Root always resolves to the official PinNote product page (/pinnote).
    // The MV3 extension has no landing page and keeps its workspace surface.
    return {
      tab: 'notes',
      slug: null,
      pathname: '/pinnote',
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/pinnote') {
    return {
      tab: 'notes',
      slug: null,
      pathname: '/pinnote',
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/features/iphone-duo-tablet') {
    return {
      tab: 'features',
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/chrome-extension') {
    return {
      tab: 'extension',
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  // Canonical Game URL is /word-break (+ /word-break/labubu); /game and
  // /mini-game stay as legacy aliases that resolve to the same tab.
  if (
    normalized === '/word-break' ||
    normalized === '/game' ||
    normalized === '/mini-game'
  ) {
    return {
      tab: 'game',
      slug: null,
      pathname: '/word-break',
      isPrivateWorkspacePath: false,
    };
  }

  for (const prefix of ['/word-break/', '/game/', '/mini-game/']) {
    if (normalized.startsWith(prefix)) {
      const slug = decodeURIComponent(normalized.slice(prefix.length)).trim().split('/')[0] || null;
      return {
        tab: 'game',
        slug,
        pathname: slug ? `/word-break/${slug}` : '/word-break',
        isPrivateWorkspacePath: false,
      };
    }
  }

  if (normalized === '/focus') {
    return { tab: 'focus', slug: null, pathname: '/focus', isPrivateWorkspacePath: true };
  }

  if (normalized === '/themes') {
    return { tab: 'themes', slug: null, pathname: '/themes', isPrivateWorkspacePath: true };
  }

  if (normalized === '/backup') {
    return { tab: 'backup', slug: null, pathname: '/backup', isPrivateWorkspacePath: true };
  }

  if (normalized === '/templates') {
    return {
      tab: 'templates',
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized.startsWith('/templates/')) {
    const slug = decodeURIComponent(normalized.slice('/templates/'.length)).trim();
    return {
      tab: 'templates',
      slug: slug || null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/guides') {
    return {
      tab: 'guides',
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/user-guide') {
    return {
      tab: 'user-guide',
      slug: null,
      pathname: '/user-guide',
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized.startsWith('/user-guide/')) {
    const slug = decodeURIComponent(normalized.slice('/user-guide/'.length)).trim();
    return {
      tab: 'user-guide',
      slug: slug || null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/blog') {
    return {
      tab: 'blog',
      slug: null,
      pathname: '/blog',
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized.startsWith('/blog/')) {
    const slug = decodeURIComponent(normalized.slice('/blog/'.length)).trim();
    return {
      tab: 'blog',
      slug: slug || null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized.startsWith('/guides/')) {
    const slug = decodeURIComponent(normalized.slice('/guides/'.length)).trim();
    return {
      tab: 'guides',
      slug: slug || null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/pricing' || normalized === '/products') {
    return {
      tab: 'pro',
      slug: null,
      pathname: '/pricing',
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/checkout') {
    return {
      tab: 'checkout',
      slug: null,
      pathname: '/checkout',
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/developers' || normalized === '/api') {
    return {
      tab: 'api',
      slug: null,
      pathname: '/developers',
      isPrivateWorkspacePath: false,
    };
  }

  // PRM-158: /shday-branding is a readable alias; canonical stays /branding-identity.
  if (normalized === '/branding-identity' || normalized === '/shday-branding') {
    return {
      tab: 'branding',
      slug: null,
      pathname: '/branding-identity',
      isPrivateWorkspacePath: false,
    };
  }

  // Inner Peace (PRM-155): public quiet-session garden ported from the
  // former aiblog Focus Garden, rebranded — canonical `/inner-peace`.
  if (normalized === '/inner-peace') {
    return {
      tab: 'inner-peace',
      slug: null,
      pathname: '/inner-peace',
      isPrivateWorkspacePath: false,
    };
  }

  // Public Pet Club pilot ([PRM-152]): canonical `/pet-club`, legacy alias
  // `/labubu-pikachu` resolves to the same public camp.
  if (normalized === '/pet-club' || normalized === '/labubu-pikachu') {
    return {
      tab: 'pet-club',
      slug: null,
      pathname: '/pet-club',
      isPrivateWorkspacePath: false,
    };
  }

  // HSBC Sao Kê canonical route; /net-log-v2 is the legacy alias (301 in
  // public/_redirects at the edge, same tab here for PWA/deep-link fallback).
  if (normalized === '/finpocket') {
    return {
      tab: 'finpocket',
      slug: null,
      pathname: '/finpocket',
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/hsbc-sao-ke' || normalized === '/net-log-v2') {
    return {
      tab: 'netlog-v2',
      slug: null,
      pathname: '/hsbc-sao-ke',
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/changelog') {
    return {
      tab: 'changelog',
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: false,
    };
  }

  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    const adminSlug = normalized.startsWith('/admin/')
      ? decodeURIComponent(normalized.slice('/admin/'.length)).trim().replace(/\/+$/, '') || null
      : null;
    return {
      tab: 'admin',
      slug: adminSlug,
      pathname: normalized,
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/partner-report' || normalized.startsWith('/partner-report/')) {
    const shareToken = normalized.startsWith('/partner-report/')
      ? decodeURIComponent(normalized.slice('/partner-report/'.length)).trim()
      : null;
    return {
      tab: 'partner-report',
      slug: shareToken || null,
      pathname: normalized,
      isPrivateWorkspacePath: true,
    };
  }

  if (normalized === '/auth') {
    return {
      tab: 'auth',
      slug: null,
      pathname: '/auth',
      isPrivateWorkspacePath: true,
    };
  }

  if (
    normalized === '/app' ||
    normalized.startsWith('/notes') ||
    normalized === '/settings'
  ) {
    const requestedTab = params.get('tab');
    const tab: NavTab =
      requestedTab === 'focus'
        ? 'focus'
        : requestedTab === 'backup'
          ? 'backup'
          : requestedTab === 'themes'
            ? 'themes'
            : normalized === '/settings'
              ? 'backup'
              : 'notes';
    return {
      tab,
      slug: null,
      pathname: normalized,
      isPrivateWorkspacePath: true,
    };
  }

  // Unknown paths resolve to the PinNote workspace (same as `/`), never to the
  // retired 'home' landing tab — that view has no URL since `/` → /pinnote,
  // so it rendered without the shell header/breadcrumb under a wrong URL.
  void isExtensionSurface;
  return {
    tab: 'notes',
    slug: null,
    pathname: '/pinnote',
    isPrivateWorkspacePath: true,
  };
}

export function buildPathForTab(tab: NavTab, slug?: string | null): string {
  return withBasePath(buildPathForTabInternal(tab, slug));
}

function buildPathForTabInternal(tab: NavTab, slug?: string | null): string {
  switch (tab) {
    case 'features':
      return '/features/iphone-duo-tablet';
    case 'extension':
      return '/chrome-extension';
    case 'extension-welcome':
      return '/extension-welcome';
    case 'templates':
      return slug ? `/templates/${encodeURIComponent(slug)}` : '/templates';
    case 'guides':
      return slug ? `/guides/${encodeURIComponent(slug)}` : '/guides';
    case 'user-guide':
      return slug ? `/user-guide/${encodeURIComponent(slug)}` : '/user-guide';
    case 'blog':
      return slug ? `/blog/${encodeURIComponent(slug)}` : '/blog';
    case 'pro':
      return '/pricing';
    case 'checkout':
      return '/checkout';
    case 'branding':
      return '/branding-identity';
    case 'pet-club':
      return '/pet-club';
    case 'inner-peace':
      return '/inner-peace';
    case 'netlog-v2':
      return '/hsbc-sao-ke';
    case 'finpocket':
      return '/finpocket';
    case 'changelog':
      return '/changelog';
    case 'admin':
      return slug ? `/admin/${slug.split('/').map((seg) => encodeURIComponent(seg)).join('/')}` : '/admin';
    case 'partner-report':
      return slug ? `/partner-report/${encodeURIComponent(slug)}` : '/partner-report';
    case 'auth':
      return '/auth';
    case 'api':
      return '/developers';
    case 'focus':
      return '/focus';
    case 'themes':
      return '/themes';
    case 'backup':
      return '/backup';
    case 'game':
      return slug === 'labubu' ? '/word-break/labubu' : '/word-break';
    case 'notes':
      return '/pinnote';
    case 'home':
    default:
      return '/';
  }
}

function buildSoftwareAppSchema(origin: string): Record<string, unknown> {
  return {
    '@type': 'SoftwareApplication',
    name: 'PinNote',
    url: `${origin}/`,
    applicationCategory: 'ProductivityApplication',
    operatingSystem: 'iOS, iPadOS, Android, Windows, macOS, ChromeOS',
    inLanguage: ['en', 'vi'],
    description:
      'Zero-latency dual-screen quick notes PWA and Chrome Extension (Manifest V3) built for iPhone, iPad, and large screens with offline Markdown slash commands and AES-256 encrypted backups. App thích hợp với iPhone Duo — app ghi chú cho iPhone DUO với ghi chú hai màn hình 780px, ứng dụng note cho DUO iphone ghi nhanh, lưu tức thì, đồng bộ đa thiết bị.',
    keywords: [
      'App Thích Hợp Với iPhone Duo',
      'app ghi chú cho iphone DUO',
      'ứng dụng note cho DUO iphone',
      'iPhone Duo note app',
      'dual screen notes',
    ],
    offers: [
      { '@type': 'Offer', name: 'Free Tier', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Pro Monthly', price: '5', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Pro Yearly', price: '48', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Lifetime License', price: '99', priceCurrency: 'USD' },
    ],
  };
}

function buildFaqSchema(): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: SEO_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export interface BlogPostSeoInput {
  titleVi: string;
  titleEn: string;
  excerptVi: string;
  excerptEn: string;
  publishDate: string;
  tags: string[];
  author: string;
  coverImage?: string;
}

function ogImageUrl(origin: string, sitePath: string): string {
  if (/^https?:\/\//i.test(sitePath)) return sitePath;
  sitePath = withOgVersion(sitePath);
  const base = import.meta.env.BASE_URL || '/';
  const withBase = `${base.endsWith('/') ? base : `${base}/`}${sitePath.replace(/^\//, '')}`;
  return `${origin.replace(/\/+$/, '')}${withBase}`;
}

export function resolveRouteSeoMeta(
  tab: NavTab,
  slug: string | null,
  currentPathname: string,
  origin: string,
  blogPost?: BlogPostSeoInput | null
): RouteSeoMeta {
  const normalizedPath = currentPathname.replace(/\/+$/, '') || '/';
  const baseApp = buildSoftwareAppSchema(origin);
  const baseFaq = buildFaqSchema();

  // Strict NOINDEX boundary for private workspace, settings, auth, admin, and extension onboarding
  if (
    isPrivatePath(normalizedPath) ||
    tab === 'admin' ||
    tab === 'auth' ||
    tab === 'focus' ||
    tab === 'themes' ||
    tab === 'backup' ||
    tab === 'game' ||
    tab === 'extension-welcome' ||
    tab === 'checkout' ||
    tab === 'partner-report'
  ) {
    const labelMap: Partial<Record<NavTab, string>> = {
      admin: 'Admin Zone – PinNote',
      checkout: 'PinNote Checkout – Thanh toán an toàn',
      'partner-report': 'Brand Sponsorship Performance Report – PinNote',
      auth: 'Sign In with Google – PinNote',
      focus: 'Focus Mode Workspace – PinNote',
      themes: 'Workspace Themes – PinNote',
      backup: 'Encrypted Backups & Settings – PinNote',
      game: 'Word Break – PinNote',
      'extension-welcome': 'Welcome to PinNote Chrome Extension',
      notes: 'Private Workspace – PinNote',
    };
    return {
      title: labelMap[tab] ?? 'Workspace – PinNote',
      description: 'Private local-first PinNote workspace.',
      canonicalPath: normalizedPath,
      indexable: false,
      ogType: 'website',
      jsonLdGraph: [],
      // Shareable noindex surfaces (checkout, word-break) still carry their
      // own 1200x630 cover so pasted links render a proper wide card.
      ...(tab === 'checkout'
        ? { image: { url: ogImageUrl(origin, '/og/checkout.png'), width: 1200, height: 630, alt: 'PinNote Checkout – thanh toán an toàn trên shday.app' } }
        : tab === 'game'
          ? { image: { url: ogImageUrl(origin, '/og/word-break.png'), width: 1200, height: 630, alt: 'Word Break – trò chơi nối chữ trên shday.app' } }
          : {}),
    };
  }

  if (tab === 'features') {
    return {
      title: 'PinNote iPhone Duo & iPad Split-Screen Quick Notes',
      description:
        'Explore PinNote dual-screen 780px iPhone Duo, iPad split view, 390px Single Phone mode, live Markdown slash commands, and zero-latency offline PWA design.',
      canonicalPath: '/features/iphone-duo-tablet',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
    };
  }

  if (tab === 'extension') {
    return {
      title: 'PinNote Chrome Extension (Manifest V3) – Quick Capture',
      description:
        'Pin a zero-latency Markdown scratchpad to your Chrome toolbar. Capture links, snippets, and checklists with Alt+Shift+P and local-first privacy.',
      canonicalPath: '/chrome-extension',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
    };
  }

  if (tab === 'templates') {
    const tpl = slug ? PUBLIC_TEMPLATES.find((t) => t.slug === slug) : null;
    if (tpl) {
      return {
        title: tpl.seoTitle,
        description: tpl.seoDescription,
        canonicalPath: `/templates/${tpl.slug}`,
        indexable: true,
        ogType: 'article',
        jsonLdGraph: [
          baseApp,
          {
            '@type': 'HowTo',
            name: tpl.title,
            description: tpl.seoDescription,
            url: `${origin}/templates/${tpl.slug}`,
          },
        ],
      };
    }
    return {
      title: 'PinNote Markdown Templates – Daily, Sprint & HCMC Expat',
      description:
        'Browse ready-to-use Markdown scratchpad templates for daily priorities, engineering standups, Ho Chi Minh City expat checklists, and Chrome clipping.',
      canonicalPath: '/templates',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
    };
  }

  if (tab === 'guides') {
    const guide = slug ? PUBLIC_GUIDES.find((g) => g.slug === slug) : null;
    if (guide) {
      return {
        title: guide.seoTitle,
        description: guide.seoDescription,
        canonicalPath: `/guides/${guide.slug}`,
        indexable: true,
        ogType: 'article',
        jsonLdGraph: [
          baseApp,
          {
            '@type': 'Article',
            headline: guide.title,
            description: guide.seoDescription,
            datePublished: guide.publishedAt,
            inLanguage: 'en',
            url: `${origin}/guides/${guide.slug}`,
            publisher: { '@type': 'Organization', name: 'PinNote' },
          },
        ],
      };
    }
    return {
      title: 'PinNote Productivity Guides – iPhone PWA & Remote Work',
      description:
        'Practical guides on iPhone & iPad PWA setup, Chrome quick-capture workflows, and offline-first remote productivity in Ho Chi Minh City and worldwide.',
      canonicalPath: '/guides',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
    };
  }

  if (tab === 'pro') {
    return {
      title: 'PinNote Pricing – Free Forever, Pro & Lifetime Plans',
      description:
        'Compare PinNote Free, Pro ($4/mo yearly), Multi-Device Pack, and Lifetime ($99) plans with Focus Mode, AES-256 backups, Paid Sync API, and clean A4 PDF export.',
      canonicalPath: '/pricing',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
    };
  }

  if (tab === 'api') {
    return {
      title: 'PinNote Paid Sync API – Personal Website & Device Sync Docs',
      description:
        'Sync PinNote Markdown notes to Astro, Next.js, static blogs, and personal devices via authenticated REST endpoints, scoped API keys, and HMAC-signed webhooks.',
      canonicalPath: '/developers',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp],
    };
  }

  if (tab === 'changelog') {
    return {
      title: 'PinNote Changelog – Product Releases & Updates',
      description:
        'Track the latest PinNote PWA and Chrome Extension updates, including Markdown slash commands, iPhone Duo layout upgrades, and offline tools.',
      canonicalPath: '/changelog',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp],
    };
  }

  if (tab === 'finpocket') {
    const finpocketUrl = `${origin}/finpocket`;
    return {
      title: 'FinPocket — Quản Lý Tài Chính Cá Nhân',
      description:
        'FinPocket trên shday.app: quản lý tài chính cá nhân với sổ thu chi, ngân sách danh mục theo tháng và giao dịch tự động từ email biến động số dư ngân hàng.',
      canonicalPath: '/finpocket',
      indexable: false,
      ogType: 'website',
      jsonLdGraph: [
        baseApp,
        {
          '@type': 'WebApplication',
          '@id': `${finpocketUrl}#app`,
          name: 'FinPocket',
          url: finpocketUrl,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'Any',
          inLanguage: ['vi', 'en'],
          description:
            'Quản lý tài chính cá nhân: sổ thu chi, ngân sách danh mục theo tháng và giao dịch tự động từ email biến động số dư.',
        },
      ],
    };
  }

  if (tab === 'netlog-v2') {
    const netlogUrl = `${origin}/hsbc-sao-ke`;
    return {
      title: 'HSBC Sao Kê Online — Sao Kê Tự Động & Dòng Tiền Cá Nhân',
      description:
        'HSBC Sao Kê Online trên shday.app: sao kê tự động từ email biến động số dư HSBC, theo dõi số dư hiện tại, thu chi và dòng tiền cá nhân tức thì. Ứng dụng cá nhân, không liên kết với HSBC.',
      canonicalPath: '/hsbc-sao-ke',
      indexable: false,
      ogType: 'website',
      jsonLdGraph: [
        baseApp,
        {
          '@type': 'WebApplication',
          '@id': `${netlogUrl}#app`,
          name: 'HSBC Sao Kê',
          url: netlogUrl,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'Any',
          inLanguage: ['vi', 'en'],
          description:
            'Sao kê HSBC online: số dư hiện tại, tổng thu, tổng chi và sổ giao dịch từ email biến động số dư. Ứng dụng cá nhân, không liên kết với HSBC.',
        },
      ],
    };
  }

  if (tab === 'branding') {
    const brandingUrl = `${origin}/branding-identity`;
    return {
      title: 'PinNote Brand Identity & Press Notices',
      description:
        'Explore PinNote flat 0px visual architecture, Google 4-color palette tokens, Vietnamese Telex-safe naming, and official notices.',
      canonicalPath: '/branding-identity',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [
        baseApp,
        {
          '@type': 'NewsArticle',
          '@id': `${brandingUrl}#notices-pinnote-iphone-duo`,
          headline: 'SHDAY Pinnote: Ứng dụng ghi chú theo trang cho người dùng iPhone Duo',
          alternativeHeadline: 'SHDAY Pinnote: A Page-Based Note App for iPhone Duo Users',
          description:
            'Thông cáo SHDAY Pinnote: sổ tay theo trang cho iPhone Duo, phác thảo nhanh trong họp và bảng điểm Magic The Gathering.',
          datePublished: '2026-12-11',
          dateModified: '2026-12-11',
          author: { '@type': 'Organization', name: 'SHDAY Corporate Communications' },
          publisher: { '@type': 'Organization', name: 'SHDAY' },
          mainEntityOfPage: `${brandingUrl}#notices`,
          keywords: [
            'app ghi chú cho iPhone Duo',
            'ứng dụng ghi chú theo trang',
            'Magic The Gathering score pad',
            'page-based note-taking app',
            'SHDAY Pinnote',
          ],
          inLanguage: ['vi', 'en'],
        },
      ],
    };
  }

  if (tab === 'inner-peace') {
    const innerPeaceUrl = `${origin}/inner-peace`;
    return {
      title: 'Inner Peace – Ngồi yên 25 phút, gieo một khoảng lặng | PinNote',
      description:
        'Inner Peace là đồng hồ thiền online trên shday.app: ngồi yên 5–60 phút, nhịp đều Pomodoro được làm mềm hoặc một phiên lặng liền mạch, cây bình yên lớn dần theo thời gian. Free online meditation timer with a growing peace tree.',
      canonicalPath: '/inner-peace',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [
        baseApp,
        {
          '@type': 'WebApplication',
          '@id': `${innerPeaceUrl}#app`,
          name: 'Inner Peace — Thiền online & khoảng lặng có nhịp',
          url: innerPeaceUrl,
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Any',
          inLanguage: ['vi', 'en'],
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          description:
            'Ứng dụng thiền online miễn phí: phiên lặng 5–60 phút với cây bình yên lớn dần theo tiến độ trên shday.app.',
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${innerPeaceUrl}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Inner Peace' },
          ],
        },
      ],
    };
  }

  if (tab === 'pet-club') {
    const petClubUrl = `${origin}/pet-club`;
    return {
      title: 'Nuôi Labubu & Pikachu pixel miễn phí – Labubu & Pikachu Club | PinNote',
      description:
        'Trại nuôi thú pixel Labubu & Pikachu miễn phí: chăm bé, tích độ thân thiết và mở khóa đủ 38 nhân vật theo mốc thời gian chơi Word Break công khai — không bốc thăm, không trả phí. Free Labubu & Pikachu pixel pet camp on shday.app.',
      canonicalPath: '/pet-club',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [
        baseApp,
        {
          '@type': 'WebApplication',
          '@id': `${petClubUrl}#app`,
          name: 'Labubu & Pikachu Club — Nuôi thú pixel miễn phí',
          url: petClubUrl,
          applicationCategory: 'GameApplication',
          operatingSystem: 'Any',
          inLanguage: ['vi', 'en'],
          description:
            'Trại nuôi thú ảo pixel art Labubu & Pikachu miễn phí, mở khóa nhân vật theo mốc thời gian chơi Word Break trên shday.app.',
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${petClubUrl}#breadcrumb`,
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: 'Labubu & Pikachu Club' },
          ],
        },
      ],
    };
  }

  if (tab === 'blog') {
    if (slug && blogPost) {
      const blogPosting = {
        '@type': 'BlogPosting',
        headline: blogPost.titleVi,
        alternativeHeadline: blogPost.titleEn || undefined,
        description: blogPost.excerptVi || blogPost.excerptEn,
        datePublished: blogPost.publishDate,
        author: { '@type': 'Organization', name: blogPost.author || 'PinNote Team' },
        publisher: { '@type': 'Organization', name: 'PinNote' },
        mainEntityOfPage: `${origin}/blog/${encodeURIComponent(slug)}`,
        keywords: [
          'App Thích Hợp Với iPhone Duo',
          'app ghi chú cho iphone DUO',
          'ứng dụng note cho DUO iphone',
          ...blogPost.tags,
        ],
        inLanguage: ['vi', 'en'],
      };
      const duoFaqGraph =
        slug === 'pinnote-iphone-duo-note-taking-app'
          ? [
              {
                '@type': 'FAQPage',
                '@id': `${origin}/blog/${encodeURIComponent(slug)}#faq`,
                inLanguage: ['vi', 'en'],
                mainEntity: [
                  {
                    '@type': 'Question',
                    name: 'Ứng dụng ghi chú tốt nhất cho iPhone Duo nên có gì?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Nên mở nhanh, lưu ngay, tổ chức theo trang rõ ràng và dùng tốt cho họp, phác thảo ý và ghi điểm — kèm xem lại, tìm kiếm và xuất bản ghi gọn gàng.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'What should the best note-taking app for iPhone Duo include?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'It should open fast, save instantly, organize notes clearly by page, and work well for meetings, idea sketches, and score tracking — with easy review, search, and export.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'PinNote có hỗ trợ viết bằng bút stylus như GoodNotes không?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Không — PinNote là sổ tay Markdown theo trang, không phải ứng dụng vẽ nét mực chuyên dụng. Hãy dùng nó cho ghi chú, phác thảo cấu trúc và bảng điểm dạng văn bản; chọn app vẽ mực riêng nếu bạn cần nét viết tay tự do.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'Does PinNote support stylus handwriting like GoodNotes?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'No — PinNote is a page-based Markdown notebook, not a dedicated ink-drawing app. Use it for notes, structured sketches, and text score pads; pick a separate ink app if you need freehand handwriting.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'App ghi chú theo trang khác gì canvas cuộn vô tận?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Theo trang, mỗi cuộc họp hay mỗi ván đấu là một trang có đầu và cuối, dễ đặt tiêu đề, tìm lại và chia sẻ. Canvas vô tận tiện cho sơ đồ lớn nhưng dễ kéo dài, khó đánh số trang và khó in đúng khổ giấy.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'How is a page-based note app different from an infinite scrolling canvas?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Page-based notes give each meeting or game a clear beginning and end, making titling, retrieval, and sharing easier. An infinite canvas suits large diagrams but can sprawl and is harder to paginate or print at a set size.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'Dùng PinNote làm bảng tính điểm Magic The Gathering được không?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Được, ở dạng văn bản theo trang: mỗi ván một trang, ghi điểm sinh lực qua các lượt và ghi chú quyết định sai lầm. Đây là sổ ghi điểm cá nhân, không liên kết với Wizards of the Coast.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'Can I use PinNote as a Magic The Gathering score pad?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Yes, as a text-based page pad: one page per game, recording life total by turn and noting key mistakes. It is a personal score notebook, not affiliated with Wizards of the Coast.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'Gói Pack-3 của PinNote gồm những gì?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Pack-3 là $60 thanh toán theo năm cho 3 hồ sơ trên một tài khoản Google, gồm toàn bộ quyền lợi Pro cả năm và Paid Sync API 50K yêu cầu mỗi tháng.',
                    },
                  },
                  {
                    '@type': 'Question',
                    name: 'What does the Pinnote Pack-3 plan include?',
                    acceptedAnswer: {
                      '@type': 'Answer',
                      text: 'Pack-3 costs $60 billed yearly for 3 profiles on one Google account, including every Pro Yearly benefit and the Paid Sync API at 50K requests per month.',
                    },
                  },
                ],
              },
            ]
          : [];
      const coverPath = blogPost.coverImage || `/og/${slug}.png`;
      return {
        title: `${blogPost.titleVi} | PinNote Tech Blog`,
        description: blogPost.excerptVi || blogPost.excerptEn,
        canonicalPath: `/blog/${encodeURIComponent(slug)}`,
        indexable: true,
        ogType: 'article',
        jsonLdGraph: [baseApp, blogPosting, ...duoFaqGraph],
        image: {
          url: ogImageUrl(origin, coverPath),
          width: 1200,
          height: 630,
          alt: blogPost.titleEn ? `${blogPost.titleVi} · ${blogPost.titleEn}` : blogPost.titleVi,
        },
      };
    }
    return {
      title: 'Tech Blog · Nhật ký kỹ thuật PinNote — App Thích Hợp Với iPhone Duo',
      description:
        'Bài viết kỹ thuật song ngữ Việt–English của PinNote về app thích hợp với iPhone Duo, app ghi chú cho iPhone DUO và ứng dụng note cho DUO iPhone: chẩn đoán lỗi thật, quy trình split-screen 780px và bài học vận hành. · Bilingual Vietnamese–English technical writing from the PinNote team.',
      canonicalPath: slug ? `/blog/${encodeURIComponent(slug)}` : '/blog',
      indexable: true,
      ogType: 'article',
      jsonLdGraph: [baseApp],
      image: {
        url: ogImageUrl(origin, '/og/blog.png'),
        width: 1200,
        height: 630,
        alt: 'Nhật ký kỹ thuật PinNote · The PinNote technical journal',
      },
    };
  }

  if (tab === 'user-guide') {
    return {
      title: 'PinNote Bilingual User Guide (Tiếng Việt & English)',
      description:
        'Official Vietnamese–English paired PinNote User Guides for Admin, Paid Plan Users, Free Logged-In Google SSO Users, and Guests with verified offline downloads.',
      canonicalPath: slug ? `/user-guide/${encodeURIComponent(slug)}` : '/user-guide',
      indexable: true,
      ogType: 'article',
      jsonLdGraph: [baseApp],
    };
  }

  // PRM-150 landing (`/`): EN-first public homepage; the VI toggle flips the
  // visible UI language, and og:locale follows via applyRouteSeoHead.
  if (tab === 'home') {
    return {
      title: 'PinNote — Dual-Screen Quick Notes for iPhone Duo, iPad & Desktop',
      description:
        'PinNote is a zero-latency dual-screen note PWA and Chrome Extension: Markdown slash commands, split 780px Duo layout, offline-first capture, and encrypted sync across devices. PinNote — app ghi chú cho iPhone Duo: app thích hợp với iPhone Duo nhờ hai màn hình 780px, ứng dụng note cho DUO iPhone ghi nhanh, lưu tức thì.',
      canonicalPath: '/',
      indexable: true,
      ogType: 'website',
      jsonLdGraph: [baseApp, baseFaq],
      image: {
        url: ogImageUrl(origin, '/og/home.png'),
        width: 1200,
        height: 630,
        alt: 'PinNote — Ứng dụng ghi chú hai màn hình cho iPhone Duo trên shday.app',
      },
    };
  }

  return {
    title: 'PinNote Workspace – Private Notes',
    description: 'Private local-first PinNote workspace.',
    canonicalPath: normalizedPath,
    indexable: false,
    ogType: 'website',
    jsonLdGraph: [],
  };
}

function upsertMetaTag(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attrName}="${attrValue}"]`
  );
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(
  rel: string,
  href: string,
  extraAttr?: { name: string; value: string }
): void {
  const selector = extraAttr
    ? `link[rel="${rel}"][${extraAttr.name}="${extraAttr.value}"]`
    : `link[rel="${rel}"]`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (extraAttr) el.setAttribute(extraAttr.name, extraAttr.value);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Synchronizes document title, robots boundary, canonical, hreflang, OG/Twitter tags,
 * and safe JSON-LD structured data in document.head on every route or locale change.
 */
export function applyRouteSeoHead(
  meta: RouteSeoMeta,
  locale: SupportedLocale
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const origin = window.location.origin;
  const canonicalUrl = `${origin}${meta.canonicalPath}`;

  document.documentElement.lang = locale;
  document.title = meta.title;

  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag(
    'name',
    'robots',
    meta.indexable ? 'index, follow' : 'noindex, nofollow'
  );

  // OpenGraph & Twitter cards
  upsertMetaTag('property', 'og:type', meta.ogType);
  upsertMetaTag('property', 'og:site_name', 'PinNote');
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:locale', locale === 'vi' ? 'vi_VN' : 'en_US');
  upsertMetaTag(
    'property',
    'og:locale:alternate',
    locale === 'vi' ? 'en_US' : 'vi_VN'
  );

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);

  // OG/Twitter image: set when the route carries one, otherwise remove stale tags from the previous route.
  const removeMetaTag = (attrName: 'name' | 'property', attrValue: string) => {
    document.head
      .querySelectorAll(`meta[${attrName}="${attrValue}"]`)
      .forEach((el) => el.remove());
  };
  // Routes without an explicit image fall back to the generated OG manifest
  // by canonical path, so every public route carries its own 1200x630 cover
  // at runtime too (matching the static per-route stubs built for crawlers).
  const fallbackPath = !meta.image ? ogImageForPath(meta.canonicalPath) : undefined;
  const effectiveImage = meta.image ?? (fallbackPath
    ? { url: absoluteOgImageUrl(origin, fallbackPath), width: 1200, height: 630, alt: meta.title }
    : undefined);
  if (effectiveImage) {
    upsertMetaTag('property', 'og:image', effectiveImage.url);
    if (effectiveImage.url.startsWith('https://')) {
      upsertMetaTag('property', 'og:image:secure_url', effectiveImage.url);
    }
    upsertMetaTag('property', 'og:image:width', String(effectiveImage.width));
    upsertMetaTag('property', 'og:image:height', String(effectiveImage.height));
    upsertMetaTag('property', 'og:image:alt', effectiveImage.alt);
    upsertMetaTag('name', 'twitter:image', effectiveImage.url);
  } else {
    removeMetaTag('property', 'og:image');
    removeMetaTag('property', 'og:image:secure_url');
    removeMetaTag('property', 'og:image:width');
    removeMetaTag('property', 'og:image:height');
    removeMetaTag('property', 'og:image:alt');
    removeMetaTag('name', 'twitter:image');
  }

  // Canonical & hreflang links (only advertise alternates on indexable public routes)
  upsertLinkTag('canonical', canonicalUrl);
  if (meta.indexable) {
    upsertLinkTag('alternate', canonicalUrl, { name: 'hreflang', value: 'en' });
    upsertLinkTag('alternate', `${canonicalUrl}?lang=vi`, {
      name: 'hreflang',
      value: 'vi',
    });
    upsertLinkTag('alternate', canonicalUrl, {
      name: 'hreflang',
      value: 'x-default',
    });
  }

  // Dynamic JSON-LD structured data (XSS-safe serialization via textContent)
  const existingDynamic = document.getElementById('pinnote-dynamic-ldjson');
  if (meta.indexable && meta.jsonLdGraph.length > 0) {
    const script =
      (existingDynamic as HTMLScriptElement | null) ??
      document.createElement('script');
    script.id = 'pinnote-dynamic-ldjson';
    script.type = 'application/ld+json';
    const payload = {
      '@context': 'https://schema.org',
      '@graph': meta.jsonLdGraph,
    };
    script.textContent = JSON.stringify(payload).replace(/</g, '\\u003c');
    if (!existingDynamic) {
      document.head.appendChild(script);
    }
  } else if (existingDynamic) {
    existingDynamic.remove();
  }
}
