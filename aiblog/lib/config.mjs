/**
 * Cấu hình chung cho AIBLOG — viết tiếng Việt trước, English là bản dịch.
 *
 * AIBLOG là site tĩnh sinh từ Markdown, chạy trên Cloudflare Workers Assets.
 * Mọi URL canonical đều lấy từ AIBLOG_SITE_URL. [PRM-148] Mặc định preview
 * `*.workers.dev`: `subdomain aiblog cũ (đã gỡ)` thuộc Worker Still Here (D1 `stillhere-db`).
 * (trỏ về canonical của chính site tĩnh này, không trỏ về domain Still Here).
 */

export const SITE_URL = (process.env.AIBLOG_SITE_URL || 'https://aiblog.tamsudev-com.workers.dev').replace(/\/+$/, '');
export const SITE_NAME = 'AIBLOG';
export const SITE_TAGLINE_VI = 'Kỹ thuật AI & Cloudflare, viết cho người phải ship sản phẩm.';
export const SITE_TAGLINE_EN = 'AI & Cloudflare engineering notes for people who ship.';
export const ROOT_BRAND = 'shday.vn';
export const ROOT_BRAND_URL = 'https://shday.app/';
export const AUTHOR = 'AIBLOG Editorial';
export const DEFAULT_LOCALE = 'vi';
export const LOCALES = ['vi', 'en'];

export const LOCALE_META = {
  vi: {
    htmlLang: 'vi',
    ogLocale: 'vi_VN',
    shortLabel: 'VI',
    switchLabel: 'EN',
    name: 'Tiếng Việt',
    dateLocale: 'vi',
    rssLanguage: 'vi-vn',
    dir: 'ltr',
  },
  en: {
    htmlLang: 'en',
    ogLocale: 'en_US',
    shortLabel: 'EN',
    switchLabel: 'VI',
    name: 'English',
    dateLocale: 'en',
    rssLanguage: 'en-us',
    dir: 'ltr',
  },
};

/** Ghép path theo locale. VI là locale gốc, EN nằm dưới /en/. */
export function localePath(locale, path = '/') {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (locale === 'vi') return clean;
  if (clean === '/') return '/en/';
  return `/en${clean}`;
}

/** Bỏ prefix /en/ để lấy path gốc dùng cho hreflang. */
export function basePath(path) {
  if (path === '/en' || path === '/en/') return '/';
  if (path.startsWith('/en/')) return path.slice(3) || '/';
  return path;
}

/** Path của locale còn lại, giữ nguyên nội dung trang. */
export function alternateLocalePath(locale, path) {
  const base = basePath(path);
  return locale === 'vi' ? localePath('en', base) : localePath('vi', base);
}

export function absoluteUrl(path = '/') {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value = '') {
  return escapeHtml(value);
}

export function tagSlug(tag) {
  return String(tag)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

const VI_MONTHS = ['thg 1', 'thg 2', 'thg 3', 'thg 4', 'thg 5', 'thg 6', 'thg 7', 'thg 8', 'thg 9', 'thg 10', 'thg 11', 'thg 12'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseDateParts(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  if (!match) return null;
  const [, year, month, day] = match;
  const parsed = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(parsed.getTime())) return null;
  return { year: Number(year), month: Number(month), day: Number(day) };
}

export function formatDate(date, locale = 'vi') {
  const parts = parseDateParts(date);
  if (!parts) return String(date || '');
  if (locale === 'vi') return `${parts.day} ${VI_MONTHS[parts.month - 1]}, ${parts.year}`;
  return `${EN_MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
}

export function formatDateShort(date, locale = 'vi') {
  const parts = parseDateParts(date);
  if (!parts) return String(date || '');
  if (locale === 'vi') return `${String(parts.day).padStart(2, '0')}.${String(parts.month).padStart(2, '0')}.${parts.year}`;
  return `${EN_MONTHS[parts.month - 1]} ${String(parts.day).padStart(2, '0')}, ${parts.year}`;
}

export function readingTimeLabel(words, locale) {
  const minutes = Math.max(1, Math.ceil(Number(words || 0) / (locale === 'vi' ? 200 : 220)));
  return locale === 'vi' ? `${minutes} phút đọc` : `${minutes} min read`;
}

export function readingMinutes(words, locale) {
  return Math.max(1, Math.ceil(Number(words || 0) / (locale === 'vi' ? 200 : 220)));
}

export const UI = {
  vi: {
    skip: 'Bỏ qua điều hướng',
    navPosts: 'Bài viết',
    navTopics: 'Chủ đề',
    navAbout: 'Giới thiệu',
    navSearch: 'Tìm kiếm',
    brandSub: 'AI & TECH JOURNAL',
    home: 'Trang chủ',
    posts: 'Bài viết',
    topics: 'Chủ đề',
    read: 'Đọc bài',
    readMore: 'Đọc tiếp',
    featured: 'Bài nổi bật',
    latest: 'Mới xuất bản',
    issue: 'Số 01',
    editorNote: 'Ghi chú biên tập',
    editorNoteBody:
      'Mỗi bài đều bắt đầu từ một vấn đề production cụ thể: log thật, số đo thật, một quyết định kiến trúc có thể kiểm chứng. Không danh sách mẹo vặt, không hứa hẹn “10x”.',
    principles: 'Nguyên tắc',
    principle1: 'Viết sau khi đã chạy thật, không viết sau khi chỉ đọc docs.',
    principle2: 'Tiếng Việt là bản gốc; English là bản dịch đầy đủ.',
    principle3: 'Code ngắn, số đo rõ, luôn chỉ ra điều kiện biên.',
    index: 'Mục lục',
    allPosts: 'Tất cả bài viết',
    allTopics: 'Tất cả chủ đề',
    tagCount: (n) => `${n} bài`,
    by: 'Bởi',
    published: 'Xuất bản',
    updated: 'Cập nhật',
    minuteRead: (n) => `${n} phút đọc`,
    minRead: (n) => `${n} min read`,
    tags: 'Thẻ',
    backHome: 'Về trang chủ',
    backPosts: 'Tất cả bài viết',
    related: 'Đọc tiếp',
    source: 'Nguồn & ghi chú',
    rss: 'RSS',
    rssTitle: 'RSS · AIBLOG',
    searchTitle: 'Tìm kiếm',
    searchLead: 'Tìm theo tiêu đề, mô tả, thẻ hoặc nội dung. Kết quả lọc ngay trên trình duyệt, không gọi API bên ngoài.',
    searchPlaceholder: 'Ví dụ: Workers, RAG, prompt…',
    searchButton: 'Tìm',
    searchClear: 'Xóa',
    searchResults: (n) => `${n} kết quả`,
    searchEmpty: 'Không có kết quả. Thử một từ khóa ngắn hơn.',
    searchLoading: 'Đang tải chỉ mục…',
    searchError: 'Không tải được chỉ mục tìm kiếm. Kiểm tra kết nối rồi thử lại.',
    searchHint: 'Nhập ít nhất một ký tự. Dữ liệu tìm kiếm là tĩnh, tải một lần.',
    noResults: 'Chưa có bài viết.',
    notFoundTitle: '404 · Không tìm thấy trang',
    notFoundLead: 'Đường dẫn này không tồn tại hoặc đã được chuyển. Thử tìm kiếm hoặc về trang chủ.',
    notFoundSearch: 'Tìm bài viết',
    aboutTitle: 'Giới thiệu',
    aboutLead: 'AIBLOG là tạp chí kỹ thuật về AI, Cloudflare và những quyết định kỹ thuật phải trả giá bằng thời gian chạy thật.',
    aboutP1:
      'Chúng tôi viết cho lập trình viên, kỹ sư hạ tầng và người làm sản phẩm — những người cần biết một mô hình AI thực sự chạy thế nào ở edge, tốn bao nhiêu, hỏng ở đâu và sửa ra sao. Mỗi bài có code, số đo hoặc một runbook có thể lặp lại.',
    aboutP2:
      'AIBLOG là một dự án biên tập độc lập dưới mái nhà shday.vn. Site chạy trên Cloudflare Workers với static assets: không máy chủ thường trực, không database cho phần đọc, không phụ thuộc API bên thứ ba khi tải trang. Toàn bộ nội dung được sinh từ Markdown trong repository và deploy bằng một lệnh.',
    aboutP3:
      'Tiếng Việt là ngôn ngữ gốc. Bản English không phải bản tóm tắt — đó là bản dịch đầy đủ, cùng code, cùng số đo. Dùng nút VI/EN ở đầu trang để đổi ngôn ngữ mà vẫn ở đúng bài.',
    aboutPrinciples: 'Ba nguyên tắc biên tập',
    aboutPrinciple1Title: 'Production trước, lý thuyết sau',
    aboutPrinciple1Body: 'Một bài chỉ được đăng khi giải pháp đã chạy trong môi trường thật hoặc trong một mô phỏng có thể tái lập. Số đo thay cho cảm giác.',
    aboutPrinciple2Title: 'Song ngữ đầy đủ',
    aboutPrinciple2Body: 'Mỗi bài tồn tại ở cả VI và EN trước khi xuất bản. Không có bài “đang dịch” trên site công khai.',
    aboutPrinciple3Title: 'Tối giản có chủ đích',
    aboutPrinciple3Body: 'Giao diện 0px, không đổ bóng, không web font ngoài, không layout shift. Đọc nhanh trên mạng yếu và trên điện thoại là yêu cầu kỹ thuật, không phải khẩu hiệu.',
    aboutContact: 'Liên hệ biên tập',
    aboutContactBody: 'Góp ý, báo lỗi hoặc đề xuất chủ đề: mở issue trong repository hoặc liên hệ qua shday.vn.',
    footerNote: 'Một dự án biên tập của shday.vn. Chạy trên Cloudflare Workers.',
    footerRights: 'Bản quyền nội dung thuộc về tác giả.',
    footerNav: 'Điều hướng',
    footerMeta: 'Metadata',
    sitemap: 'Sitemap',
    langSwitch: 'Đọc bản English',
    langSwitchShort: 'English',
    toc: 'Trong bài',
    copy: 'COPY',
    copied: 'ĐÃ CHÉP',
    copyAria: 'Sao chép code',
    updatedLabel: 'Cập nhật lần cuối',
    publishedLabel: 'Xuất bản',
    homeMetaDescription:
      'AIBLOG — ghi chép kỹ thuật AI, Cloudflare Workers, RAG, prompt engineering và kiến trúc edge. Viết tiếng Việt trước, bản English đầy đủ.',
    siteDescription: 'Ghi chép kỹ thuật AI & Cloudflare: Workers, RAG, prompt engineering, queues và kiến trúc edge.',
    searchMetaDescription: 'Tìm kiếm bài viết AIBLOG theo tiêu đề, mô tả, thẻ và nội dung.',
    tagsMetaDescription: 'Tất cả chủ đề của AIBLOG: Cloudflare, AI, RAG, prompt engineering, kiến trúc edge.',
    aboutMetaDescription: 'AIBLOG là tạp chí kỹ thuật AI & Cloudflare dưới mái nhà shday.vn, viết tiếng Việt trước và dịch đầy đủ sang English.',
  },
  en: {
    skip: 'Skip to content',
    navPosts: 'Posts',
    navTopics: 'Topics',
    navAbout: 'About',
    navSearch: 'Search',
    brandSub: 'AI & TECH JOURNAL',
    home: 'Home',
    posts: 'Posts',
    topics: 'Topics',
    read: 'Read article',
    readMore: 'Read next',
    featured: 'Featured',
    latest: 'Latest',
    issue: 'Issue 01',
    editorNote: 'Editor’s note',
    editorNoteBody:
      'Every article starts from a concrete production problem: real logs, real measurements, a verifiable architecture decision. No tip lists, no “10x” promises.',
    principles: 'Principles',
    principle1: 'Write after it runs, not after reading the docs.',
    principle2: 'Vietnamese is the source; English is the complete translation.',
    principle3: 'Short code, clear measurements, explicit edge cases.',
    index: 'Index',
    allPosts: 'All posts',
    allTopics: 'All topics',
    tagCount: (n) => `${n} ${n === 1 ? 'post' : 'posts'}`,
    by: 'By',
    published: 'Published',
    updated: 'Updated',
    minuteRead: (n) => `${n} min read`,
    minRead: (n) => `${n} min read`,
    tags: 'Tags',
    backHome: 'Back to home',
    backPosts: 'All posts',
    related: 'Read next',
    source: 'Sources & notes',
    rss: 'RSS',
    rssTitle: 'RSS · AIBLOG',
    searchTitle: 'Search',
    searchLead: 'Search titles, descriptions, tags, or body text. Filtering happens in your browser; no third-party API is called.',
    searchPlaceholder: 'Try: Workers, RAG, prompt…',
    searchButton: 'Search',
    searchClear: 'Clear',
    searchResults: (n) => `${n} ${n === 1 ? 'result' : 'results'}`,
    searchEmpty: 'No results. Try a shorter keyword.',
    searchLoading: 'Loading index…',
    searchError: 'Could not load the search index. Check your connection and try again.',
    searchHint: 'Type at least one character. The search data is static and loaded once.',
    noResults: 'No posts yet.',
    notFoundTitle: '404 · Page not found',
    notFoundLead: 'This path does not exist or has moved. Try a search, or go back home.',
    notFoundSearch: 'Search articles',
    aboutTitle: 'About',
    aboutLead: 'AIBLOG is a technical journal about AI, Cloudflare, and the engineering decisions that cost real production time.',
    aboutP1:
      'We write for developers, infrastructure engineers, and product people who need to know how an AI model actually runs at the edge, what it costs, where it breaks, and how to fix it. Every article includes code, measurements, or a repeatable runbook.',
    aboutP2:
      'AIBLOG is an independent editorial project under shday.vn. The site runs on Cloudflare Workers with static assets: no always-on server, no database for reading, no third-party API on page load. Every page is generated from Markdown in the repository and deployed with one command.',
    aboutP3:
      'Vietnamese is the source language. The English version is not a summary — it is a complete translation with the same code and measurements. Use the VI/EN switch in the header to change language without losing your place.',
    aboutPrinciples: 'Three editorial principles',
    aboutPrinciple1Title: 'Production first, theory second',
    aboutPrinciple1Body: 'A piece goes live only after the solution has run in production or in a reproducible simulation. Measurements beat intuition.',
    aboutPrinciple2Title: 'Fully bilingual',
    aboutPrinciple2Body: 'Every article exists in both VI and EN before publication. There are no “translation pending” posts on the public site.',
    aboutPrinciple3Title: 'Deliberate minimalism',
    aboutPrinciple3Body: '0px corners, no shadows, no external web fonts, no layout shift. Fast reading on weak networks and phones is an engineering requirement, not a slogan.',
    aboutContact: 'Editorial contact',
    aboutContactBody: 'Feedback, corrections, or topic pitches: open an issue in the repository or reach out through shday.vn.',
    footerNote: 'An editorial project under shday.vn. Runs on Cloudflare Workers.',
    footerRights: 'Content copyright belongs to the authors.',
    footerNav: 'Navigation',
    footerMeta: 'Metadata',
    sitemap: 'Sitemap',
    langSwitch: 'Read the Vietnamese original',
    langSwitchShort: 'Tiếng Việt',
    toc: 'In this article',
    copy: 'COPY',
    copied: 'COPIED',
    copyAria: 'Copy code',
    updatedLabel: 'Last updated',
    publishedLabel: 'Published',
    homeMetaDescription:
      'AIBLOG — engineering notes on AI, Cloudflare Workers, RAG, prompt engineering, and edge architecture. Vietnamese-first with complete English translations.',
    siteDescription: 'AI & Cloudflare engineering notes: Workers, RAG, prompt engineering, queues, and edge architecture.',
    searchMetaDescription: 'Search AIBLOG articles by title, description, tags, and body text.',
    tagsMetaDescription: 'All AIBLOG topics: Cloudflare, AI, RAG, prompt engineering, edge architecture.',
    aboutMetaDescription: 'AIBLOG is a technical AI & Cloudflare journal under shday.vn, Vietnamese-first with complete English translations.',
  },
};

export function ui(locale) {
  return UI[locale] ?? UI.vi;
}
