/**
 * Các trang HTML của `/admin-only`: đăng nhập, không có quyền, lỗi đăng xuất, danh mục dự án.
 * The HTML pages of `/admin-only`: sign-in, no access, failed sign-out, project index.
 */
import { ADMIN_BASE, LOGOUT_PATH, OLD_ADMIN_BASE, adminUrlFor, loginUrl } from './adminOnly';

const HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'private, no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const CSS = `
*{box-sizing:border-box;border-radius:0}
body{margin:0;background:#fff;color:#1a1a1a;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:40px 20px 64px}
h1{font-size:28px;line-height:1.2;margin:0 0 8px}
h2{font-size:16px;margin:32px 0 8px}
p{margin:0 0 20px;color:#555}
ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
li a{display:block;min-height:64px;padding:10px 12px;border:1px solid #d9d9d9;color:inherit;text-decoration:none}
li a:hover,li a:focus-visible{border-color:#1a1a1a;background:#f6f6f6}
li span{display:block;font-size:13px;color:#666;overflow-wrap:anywhere}
.top{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;justify-content:space-between}
.btn{display:inline-block;padding:12px 18px;border:0;background:#1a1a1a;color:#fff;font:inherit;text-decoration:none;cursor:pointer}
.btn:hover,.btn:focus-visible{background:#444}`;

const esc = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(status: number, title: string, body: string): Response {
  return new Response(
    `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`,
    { status, headers: HEADERS }
  );
}

/** Lời nhắn theo mã `?auth=`; mã lạ dùng câu lỗi chung, không in lại giá trị từ URL. */
const SIGN_IN_NOTES: Record<string, string> = {
  logged_out: 'Đã đăng xuất. Đăng nhập lại khi cần dùng.',
  cancelled: 'Bạn đã hủy đăng nhập. Hãy thử lại khi sẵn sàng.',
  expired: 'Lượt đăng nhập đã hết hạn. Hãy đăng nhập lại.',
};

export function signInPage(returnTo: string, auth: string | null = null): Response {
  const note = auth === null
    ? 'Đăng nhập bằng tài khoản quản trị để tiếp tục.'
    : Object.hasOwn(SIGN_IN_NOTES, auth) ? SIGN_IN_NOTES[auth] : 'Chưa đăng nhập được. Hãy thử lại.';
  return page(401, 'Đăng nhập', `<h1>Khu vực riêng</h1><p>${note}</p><a class="btn" href="${esc(loginUrl(returnTo))}">Đăng nhập bằng Google</a>`);
}

export function deniedPage(returnTo: string): Response {
  return page(403, 'Không có quyền', `<h1>Tài khoản này không có quyền</h1><p>Hãy đăng nhập bằng tài khoản quản trị.</p><a class="btn" href="${esc(loginUrl(returnTo))}">Đổi tài khoản Google</a>`);
}

const LOGOUT_FORM = `<form method="post" action="${LOGOUT_PATH}"><button class="btn" type="submit">Đăng xuất</button></form>`;

export function logoutFailedPage(): Response {
  return page(502, 'Chưa đăng xuất được', `<h1>Chưa đăng xuất được</h1><p>Phiên quản trị vẫn còn trên trình duyệt này. Hãy thử lại.</p>${LOGOUT_FORM}`);
}

type Projects = ReadonlyArray<readonly [string, ReadonlyArray<readonly [string, string]>]>;

/** UI quản trị cũ, liệt kê ở `/admin-only/old-admin`. */
export const OLD_ADMIN: Projects = [
  ['Giao diện quản trị', [
    ['Orange V2', '/orangev2'], ['Orange V3', '/orangev3'], ['Orange V1', '/orangev2/orangev1'], ['Orange', '/orange'],
    ['Orange M13', '/orange/m13'], ['Admin Zone PinNote', '/admin'], ['SEO Dashboard', '/seo-dashboard'],
    ['Traffic & SEO Pulse', '/analytics-pulse'],
  ]],
];

/** Danh mục: [tên, đường dẫn cũ]. `/home` là trang chủ cũ. */
export const PROJECTS: Projects = [
  ['Quản trị', [
    ['Giao diện quản trị cũ', '/old-admin'], ['Partner Report', '/partner-report'],
    ['AI Quota Report', '/ai-quota-report'], ['AI Quota Tracker', '/ai-quota-tracker'],
    ['Bug Report Code Number', '/bug-report-code-number'], ['Developer Portal', '/developer-portal'], ['API PinNote', '/developers'], ['Changelog', '/changelog'],
  ]],
  ['Tài chính', [
    ['HSBC Sao Kê', '/hsbc-sao-ke'], ['FinPocket', '/finpocket'], ['shsaoke', '/shsaoke'], ['Saokett', '/saokett'],
    ['Tài chính Chill', '/chill'], ['Khai thuế TNCN', '/khaithue-tncn'], ['Lương hưu BHXH', '/luong-huu'], ['Ví SHcoin', '/wallet'],
  ]],
  ['Năng suất và công cụ', [
    ['PinNote', '/pinnote'], ['Focus', '/focus'], ['Inner Peace', '/inner-peace'], ['1Pass', '/1pass'], ['Numberize', '/numberize'],
    ['Thread Scheduler', '/chill/thread-scheduler'], ['Rút gọn link và QR', '/shorten-url-qr'], ['shnote', '/shnote'], ['shvoice', '/shvoice'],
    ['Buzi Scanner', '/buzi-scanner'], ['Image Resize Pro', '/img-resize'], ['Content Creator', '/content-creator'],
    ['LINE Sticker Studio', '/line-sticker-studio'], ['PetClub Video Editor', '/petclub-video-editor'], ['Phối màu', '/colorpalltte'],
    ['Prompt Collection', '/prompt-collection'],
  ]],
  ['Đời sống và học tập', [
    ['Motocare', '/motocare'], ['CarCare', '/carcare'], ['Travel With Chill', '/travel'], ['Viosleep', '/viosleep'],
    ['Theo dõi sức khỏe', '/theodoi-td'], ['Daily Care', '/daily-care'], ['Lịch 2027', '/lich-2027'],
    ['Thời tiết và vụ mùa', '/thoi-tiet-va-vu-mua'], ['Tiếng Hàn Chill', '/tienghan-chill'], ['Korean Studio', '/korean-studio'],
  ]],
  ['Nội dung và giải trí', [
    ['Trang chủ cũ', '/home'], ['Marketplace', '/marketplace'], ['Blog PinNote', '/blog'], ['Healing Blog', '/healing-blog'],
    ['Blog Ăn Chơi', '/blog-an-choi'], ['SCI·FI LOG', '/scifi-log'], ['Phim của tôi', '/my-cinema'], ['Quá Ngon', '/qua-ngon'],
    ['Word Break', '/word-break'], ['BubuWord', '/buboword'], ['Pet Club', '/pet-club'], ['Labubu Take!It', '/labubu-take-it'],
    ['Bảng giá', '/pricing'], ['Hướng dẫn', '/guides'], ['Mẫu ghi chú', '/templates'],
  ]],
];

function projectList(projects: Projects): string {
  return projects.map(([title, items]) =>
    `<h2>${esc(title)}</h2><ul>${items.map(([name, path]) =>
      `<li><a href="${esc(adminUrlFor(path))}">${esc(name)}<span>${esc(path)}</span></a></li>`).join('')}</ul>`).join('');
}

export function oldAdminPage(): Response {
  return page(200, 'Old admin', `<div class="top"><h1>Giao diện quản trị cũ</h1>${LOGOUT_FORM}</div><p><a href="${ADMIN_BASE}/">Về danh sách dự án</a></p><p>Các trang này sẽ được dọn hoặc sáp nhập sau. Đường dẫn cũ mở được bằng cách thêm ${OLD_ADMIN_BASE} ở đầu.</p>${projectList(OLD_ADMIN)}`);
}

export function hubPage(): Response {
  return page(200, 'Admin only', `<div class="top"><h1>Dự án shday.app</h1>${LOGOUT_FORM}</div><p>Chỉ tài khoản quản trị xem được. Đường dẫn cũ nào cũng mở được bằng cách thêm ${ADMIN_BASE} ở đầu.</p>${projectList(PROJECTS)}`);
}
