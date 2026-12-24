/**
 * Khử dữ liệu nhạy cảm khỏi prompt: mã thuần, không phụ thuộc Node hay Cloudflare,
 * nên script đồng bộ và Worker dùng chung một bản.
 *
 * Nguyên tắc: thay dữ liệu bằng biến `<YOUR_...>`, giữ nguyên khung (tiêu đề, danh sách,
 * khối code, sơ đồ ASCII, số dòng). Không chắc thì xếp rủi ro cao hơn, không tự đăng.
 *
 * Pure sanitizer shared by the sync script and the Worker. When in doubt it raises
 * the risk level; only `low` may be published without a human.
 *
 * Repo này công khai: không ghi tên dự án, Sheet ID hay tên người thật vào file này.
 */
export type Risk = 'low' | 'medium' | 'high';
export interface LiteralRule {
  pattern: string;
  match_mode: 'loose' | 'word';
  placeholder: string;
}
export interface Sanitized {
  text: string;
  placeholders: Array<{ name: string; count: number }>;
  /** Bản gốc có token hoặc khóa thật (đã thay). */
  secretFound: boolean;
}

export const SECRET = '<REDACTED_SECRET>';
const LEFT = '(?<![\\p{L}\\p{N}])';

/** Máy chủ công khai, không phải của riêng ai. Mọi máy chủ khác đều bị thay. */
const PUBLIC_HOSTS = new Set([
  'apple.com', 'developer.apple.com', 'appstoreconnect.apple.com', 'appleid.apple.com', 'apps.apple.com', 'api.appstoreconnect.apple.com',
  'google.com', 'accounts.google.com', 'console.cloud.google.com', 'oauth2.googleapis.com', 'googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com',
  'search.google.com', 'pagespeed.web.dev', 'web.dev', 'github.com', 'api.github.com', 'cloudflare.com', 'dash.cloudflare.com', 'developers.cloudflare.com',
  'api.cloudflare.com', 'polar.sh', 'api.polar.sh', 'sandbox-api.polar.sh', 'mcp.polar.sh', 'docs.polar.sh', 'schema.org', 'www.sitemaps.org', 'sitemaps.org',
  'www.w3.org', 'w3.org', 'draw.io', 'www.draw.io', 'opencode.ai', 'openrouter.ai', 'icloud.com', 'gmail.com', 'npmjs.com', 'example.com', 'localhost',
  'firebase.google.com', 'console.firebase.google.com', 'developer.mozilla.org', 'api.vietqr.io', 'claude.ai', 'claude.com', 'openai.com', 'anthropic.com',
]);
/** Trên các máy chủ này, đường dẫn trỏ tới tài nguyên riêng nên phải che. */
const OWNED_PATHS: Record<string, string> = {
  'github.com': '<YOUR_REPO>', 'api.github.com': '<YOUR_REPO>', 'apps.apple.com': '<YOUR_APP>', 'polar.sh': '<YOUR_POLAR_ORG>',
  'dash.cloudflare.com': '<YOUR_ACCOUNT>', 'console.cloud.google.com': '<YOUR_CLOUD_PROJECT>', 'console.firebase.google.com': '<YOUR_CLOUD_PROJECT>',
  'appstoreconnect.apple.com': '<YOUR_APP>',
};
/** Đuôi trông như tên miền nhưng thực ra là file hoặc code. */
const HOST = /(?<![\p{L}\p{N}@._/~<-])((?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:app|dev|com|org|sh|io|net|ai|vn|me|co|pub|studio|xyz|info|site|cloud|tech))(?![\p{L}\p{N}-])((?::\d+)?(?:\/[^\s`"'<>()[\]{}|│,;*]*)?)/giu;
const URL_WITH_SCHEME = /\b(?:https?|wss?):\/\/([^\s/`"'<>()[\]{}|│,;*?#]+)([^\s`"'<>()[\]{}|│,;*]*)/giu;
const FILE_LIKE = /(?:^|\/)[\w-]+\.(?:sh)$/i;
const ADMIN_SEGMENT = /(?:^|[/-])(?:admin|dashboard-admin|backoffice)(?:$|[/-])/i;

const SECRET_PATTERNS: RegExp[] = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\b(?:sk|pk|rk)[-_](?:live|test|ant|proj|or)?[-_]?[A-Za-z0-9_-]{16,}\b/g,
  /\b(?:cfat|cfut|cfk)_[A-Za-z0-9_-]{16,}\b/g,
  /\bpolar_(?:oat|pat|whs|cl|at|rt)_[A-Za-z0-9_-]{8,}\b/g,
  /\bwhsec_[A-Za-z0-9+/=_-]{8,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bya29\.[0-9A-Za-z_-]{20,}/g,
  /\bGOCSPX-[0-9A-Za-z_-]{10,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*)?/g,
  /\bAKfy[A-Za-z0-9_-]{20,}/g,
];
/** `password: abc123`, `API_KEY=...`. Bỏ qua tên biến, placeholder và chữ thường. */
const ASSIGNED_SECRET = /((?:password|passwd|mật khẩu|secret|token|api[ _-]?key|private[ _-]?key|client[ _-]?secret|cookie)\w*["'`]?\s*(?:=|:|là)\s*["'`]?)([^\s"'`,;|│<>()[\]{}]{6,})/giu;

function looksRandom(value: string): boolean {
  return /\d/.test(value) && /[A-Za-z]/.test(value) && !/^[A-Z][A-Z0-9_]*$/.test(value) && !/^(?:\$|env\.|process\.)/.test(value);
}

/** Biểu thức cho một cụm từ: `loose` khớp cả PocketX, pocket-x, POCKET_X. */
export function literalRegExp(rule: Pick<LiteralRule, 'pattern' | 'match_mode'>): RegExp {
  const words = rule.pattern.normalize('NFC').trim().split(/[\s_-]+/).filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (words.length === 0) throw new Error('EMPTY_RULE');
  const body = words.join('[\\s_-]{0,3}');
  // Dạng rời không cần ranh giới bên phải: `TenDuAnView` thành `<YOUR_PROJECT>View`.
  return rule.match_mode === 'word' ? new RegExp(`${LEFT}${body}(?![\\p{L}\\p{N}])`, 'giu') : new RegExp(body, 'giu');
}

const byLength = (rules: readonly LiteralRule[]): LiteralRule[] => [...rules].sort((a, b) => b.pattern.length - a.pattern.length);

function maskHost(host: string, rest: string): string {
  const name = host.toLowerCase().replace(/^\*\./, '').replace(/:\d+$/, '').replace(/\.$/, '');
  if (name === 'docs.google.com' || name === 'drive.google.com' || name === 'script.google.com') return '<YOUR_SHEET_URL>';
  if (/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0)$/.test(name)) return host + rest;
  if (PUBLIC_HOSTS.has(name)) {
    const owned = OWNED_PATHS[name];
    return host + (owned && rest.replace(/^:\d+/, '').length > 1 ? `/${owned}` : rest.replace(/[?#].*$/, ''));
  }
  const path = rest.replace(/^:\d+/, '').replace(/[?#].*$/, '');
  const tail = /[.:]+$/.exec(path)?.[0] ?? '';
  if (ADMIN_SEGMENT.test(path)) return `<YOUR_DOMAIN>/<YOUR_ADMIN_ROUTE>${tail}`;
  return `<YOUR_DOMAIN>${path}`;
}

/** Bù khoảng trắng để cạnh phải của khung ASCII không bị lệch sau khi thay chữ. */
function realign(before: string, after: string): string {
  if (before === after || !/[|│║]/.test(before)) return after;
  const split = (line: string) => line.split(/([|│║])/);
  const from = split(before);
  const to = split(after);
  if (from.length !== to.length || from.length < 3) return after;
  return to.map((cell, index) => {
    if (index === to.length - 1 || index % 2 === 1) return cell;
    const width = [...from[index]].length;
    const length = [...cell].length;
    if (length < width) return cell + ' '.repeat(width - length);
    const spare = /\s*$/.exec(cell)![0].length;
    return length > width && spare > 1 ? cell.slice(0, cell.length - Math.min(spare - 1, length - width)) : cell;
  }).join('');
}

/** Dấu vân tay của khung: số dòng, tiêu đề, danh sách, khối code, nét vẽ. */
export function structureOf(text: string): string {
  return text.split('\n').map((line) => {
    const lead = /^\s*(?:#{1,6}\s|[-*+]\s(?:\[[ xX]\]\s)?|\d+[.)]\s|```|>\s?)?/.exec(line)![0].trim();
    const box = line.replace(/[^─│┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬▶▼►→]/g, '');
    return `${lead}|${box}|${line.trim() === '' ? 0 : 1}`;
  }).join('\n');
}

export function sanitize(source: string, rules: readonly LiteralRule[]): Sanitized {
  const original = source.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u200B-\u200D\u2060\uFEFF\u0000]/g, '');
  let text = original;
  let secretFound = false;
  const secret = () => { secretFound = true; return SECRET; };

  // 1. Khóa và token, trước mọi luật khác để không bị cắt vụn.
  text = text.replace(/-----BEGIN [A-Z ]+-----[\s\S]*?(?:-----END [A-Z ]+-----|$)/g, (block) => {
    secretFound = true;
    return block.split('\n').map(() => SECRET).join('\n');
  });
  for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, secret);
  text = text.replace(ASSIGNED_SECRET, (whole, key: string, value: string) => (looksRandom(value) ? key + secret() : whole));

  // 2. Người và liên hệ.
  text = text.replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, '<YOUR_EMAIL>');
  text = text.replace(/(?<![\p{L}\p{N}.])(?:\+84|0084|0)(?:[ .-]?\d){9}(?!\d)/gu, '<YOUR_PHONE>');

  // 3. URL và tên miền.
  text = text.replace(URL_WITH_SCHEME, (_whole, host: string, rest: string) => {
    const masked = maskHost(host, rest);
    return masked.startsWith('<YOUR_SHEET_URL>') ? masked : `https://${masked}`.replace(/^https:\/\/(localhost|127\.|0\.0)/, 'http://$1');
  });
  text = text.replace(HOST, (whole, host: string, rest: string) => {
    if (FILE_LIKE.test(host) && !rest && host.split('.').length === 2 && !PUBLIC_HOSTS.has(host.toLowerCase())) return whole;
    return maskHost(host, rest);
  });

  // 4. Mã định danh.
  text = text.replace(/(?<![\p{L}\p{N}_-])1[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/gu, '<YOUR_SHEET_ID>');
  text = text.replace(/\bgid\s*[=:]\s*`?\d+/gi, 'gid=<YOUR_TAB_ID>');
  text = text.replace(/\b(?:group\.|iCloud\.)?(?:com|app|vn|io|dev|net|org|me|pass)\.(?!apple\b|google\b|github\b|android\b)[a-z][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)+/g, (whole) =>
    (/\.(?:ts|tsx|js|mjs|json|css|html|md|swift|plist|sh|get|post|use|env|DEV)$/.test(whole) ? whole : '<YOUR_BUNDLE_ID>'));
  text = text.replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, '<YOUR_ID>');
  text = text.replace(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,64}\b/g, '<YOUR_COMMIT>');
  text = text.replace(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/g, '<YOUR_TEAM_ID>');
  text = text.replace(/\b(?:gen-lang-client-\d+|macbook-\d+)\b/gi, '<YOUR_ID>');
  text = text.replace(/\b(?:PRM|SK|SHIP)-\d{1,5}\b/g, '<PROMPT_ID>');
  text = text.replace(/(?<![\p{L}\p{N}.,])\d{9,}(?![\p{L}\p{N}])/gu, '<YOUR_ID>');

  // 5. Đường dẫn trên máy cá nhân.
  text = text.replace(/(?:\/Users\/|\/home\/|\/private\/|\/tmp\/|\/var\/folders\/|~\/)[^\s`"'<>()[\]{}|│,;*]*/g, (whole) => `<YOUR_LOCAL_PATH>${/[.:]+$/.exec(whole)?.[0] ?? ''}`);

  // 6. Tên riêng do chủ dự án khai báo.
  for (const rule of byLength(rules)) text = text.replace(literalRegExp(rule), () => rule.placeholder);

  // 7. Đường dẫn quản trị còn lại và placeholder dính nhau.
  text = text.replace(/(?<![\p{L}\p{N}<>])\/(?:[a-z0-9-]*-)?admin(?:-[a-z0-9-]+)?(?:\/[\w<>.-]+)*/giu, '/<YOUR_ADMIN_ROUTE>');
  text = text.replace(/(<YOUR_ADMIN_ROUTE>)(?:[/-](?:<YOUR_ADMIN_ROUTE>|<YOUR_PROJECT>|[a-z0-9-]+))+/g, '$1');
  text = text.replace(/(<(?:YOUR|REDACTED)_[A-Z_]+>)(?:[ -]?\1)+/g, '$1');

  const lines = original.split('\n');
  const masked = text.split('\n');
  if (masked.length !== lines.length) throw new Error('STRUCTURE_CHANGED');
  text = masked.map((line, index) => realign(lines[index], line)).join('\n');
  if (structureOf(text) !== structureOf(original)) throw new Error('STRUCTURE_CHANGED');

  const counts = new Map<string, number>();
  for (const [name] of text.matchAll(/<(?:YOUR|REDACTED|PROMPT)_[A-Z_]+>/g)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return { text, placeholders: [...counts].map(([name, count]) => ({ name, count })), secretFound };
}

/**
 * Soi lại bản đã khử bằng luật rộng hơn luật thay. Trả về mã cảnh báo, không trả về
 * nội dung nghi lộ. Bất kỳ cảnh báo nào ở đây cũng là rủi ro cao.
 */
export function findLeaks(text: string, rules: readonly LiteralRule[]): string[] {
  const flags = new Set<string>();
  const plain = text.normalize('NFKC').replace(/<(?:YOUR|REDACTED|PROMPT)_[A-Z_]+>/g, ' ');
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(plain)) flags.add('email');
  if (/(?:\d[ .-]?){9,}/.test(plain.replace(/\b20\d\d[-/.]\d\d?[-/.]\d\d?(?:[ T]\d\d?:\d\d(?::\d\d)?)?/g, ' '))) flags.add('long_number');
  for (const match of plain.matchAll(HOST)) {
    const host = match[1].toLowerCase().replace(/^\*\./, '');
    if (!PUBLIC_HOSTS.has(host) && !FILE_LIKE.test(host)) flags.add('domain');
  }
  if (/\b[\w-]+\.(?:pages|workers)\.dev\b|docs\.google\.com|script\.google\.com/i.test(plain)) flags.add('domain');
  if (/\/Users\/|\/home\/\w/.test(plain)) flags.add('local_path');
  if (/-----BEGIN|\b(?:ghp_|github_pat_|whsec_|polar_oat|AKIA|AIza|GOCSPX|eyJ[A-Za-z0-9_-]{8})/.test(plain)) flags.add('secret');
  // Chuỗi dài lẫn chữ hoa, chữ thường và số thường là khóa.
  for (const [token] of plain.matchAll(/[A-Za-z0-9_-]{24,}/g)) {
    if (/\d.*\d/.test(token) && /[a-z]/.test(token) && /[A-Z]/.test(token) && !/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(token)) flags.add('secret');
  }
  for (const rule of rules) if (literalRegExp({ ...rule, match_mode: rule.match_mode }).test(plain)) flags.add('private_name');
  return [...flags].sort();
}

/** Tên công nghệ phổ biến. CamelCase ngoài danh sách này có thể là tên riêng nên cần người xem. */
const PUBLIC_NAMES = new Set(`GitHub GitLab OpenCode OpenRouter OpenAI JetBrains MacBook MacOS StoreKit TestFlight HealthKit WeatherKit WidgetKit CloudKit
AppKit UIKit SwiftUI SwiftData StoreKitTest CoreData CoreSpotlight CoreSimulator CoreGraphics AppIntents AppIntent DerivedData AppStore AppIcon InfoPlist
PrivacyInfo XcodeGen TypeScript JavaScript WebView WebKit WebCrypto WebSocket WebAssembly WebExtension IndexedDB YouTube AdMob AdSense LinkedIn WhatsApp
BlinkMacSystemFont VietQR DevOps SameSite HttpOnly UserDefaults LaunchAgent DeviceSupport ScrollView TabView GeometryReader ResizeObserver MenuBarExtra
SoftwareApplication BlogPosting WebSite BreadcrumbList GoogleMobileAds FocusState PostgreSQL MySQL NodeJS NextJS ReactDOM TailwindCSS ChatGPT DeepSeek
FaceTime AirDrop AirPods CarPlay PassKit LocalStorage SessionStorage ServiceWorker FormData ReadOnly FailClosed DarkMode LightMode AppName YourApp NetworkExtension
LocalizedStringKey ObservableObject StateObject NavigationStack NavigationSplitView ContentView`.split(/\s+/));
const CODE_NAME = /(?:View|Views|ViewModel|Modal|Page|Tab|Manager|Sheet|Config|Service|Store|Button|Card|Editor|Builder|Parser|Handler|Provider|Banner|Panel|Form|List|Row|Theme|Client|Error|Event|Guard|Boundary|Footer|Header|Breadcrumb|Extension|Intent|Plugin|Controller|Reader|Engine|Registry|Metrics|Timestamp|Id|URL)s?$/;

export function unknownNames(text: string): boolean {
  const plain = text.replace(/<(?:YOUR|REDACTED|PROMPT)_[A-Z_]+>\w*/g, ' ');
  for (const [name] of plain.matchAll(/(?<![\p{L}\p{N}_.])[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+(?![\p{L}\p{N}_])/gu)) {
    if (!PUBLIC_NAMES.has(name) && !CODE_NAME.test(name)) return true;
  }
  // Tên kiểu `XYTrustCopy`: hai ba chữ hoa đầu thường là viết tắt tên dự án.
  for (const [name] of plain.matchAll(/(?<![\p{L}\p{N}_.])[A-Z]{2,4}[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+(?![\p{L}\p{N}_])/gu)) {
    if (!/^(?:UI|NS|AS|SK|GK|MK|CG|CT|HK|UN|WK|URL|JSON|HTML|API|SEO|CSS|LS|CF|AV|PK|CK|XC|CL|WC|DB)[A-Z]/.test(name)) return true;
  }
  return false;
}

const MIN_BODY = 400;

/** Chấm rủi ro. Chỉ `low` được đăng mà không cần người duyệt. */
export function assess(parts: { title: string; summary: string; body: string; preview: string }, secretFound: boolean, rules: readonly LiteralRule[]): { risk: Risk; flags: string[] } {
  const all = [parts.title, parts.summary, parts.body, parts.preview].join('\n');
  const flags = findLeaks(all, rules);
  if (secretFound) flags.push('secret_replaced');
  const high = flags.length > 0;
  if (unknownNames(all)) flags.push('unknown_name');
  if (parts.body.length < MIN_BODY) flags.push('too_short');
  if (!parts.title.trim()) flags.push('no_title');
  return { risk: high ? 'high' : flags.length > 0 ? 'medium' : 'low', flags };
}

/** Đoạn xem trước lấy từ bản đã khử, tối đa 280 ký tự và không quá 1/5 nội dung. */
export function previewOf(body: string): string {
  const lines = body.split('\n').map((item) => item.replace(/^[\s#>*+-]+|\*\*/g, '').trim()).filter((item) => !/^[|│┌└├]/.test(item));
  // Dòng "Mục tiêu" nói rõ prompt làm gì hơn dòng đầu tiên.
  const line = lines.find((item) => item.length >= 40 && /^(?:mục tiêu|objective|goal)/i.test(item)) ?? lines.find((item) => item.length >= 60) ?? '';
  const limit = Math.min(280, Math.floor(body.length / 5));
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1);
  // Không cắt giữa placeholder hay giữa từ.
  return `${cut.replace(/<[A-Z_]*$/, '').replace(/\s+\S*$/, '')}…`;
}

export const BUILTIN_RULES: ReadonlyArray<readonly [string, string, string]> = [
  ['secret', SECRET, 'Token, API key, khóa riêng, JWT, mật khẩu được gán giá trị'],
  ['email', '<YOUR_EMAIL>', 'Địa chỉ email'],
  ['phone', '<YOUR_PHONE>', 'Số điện thoại Việt Nam'],
  ['domain', '<YOUR_DOMAIN>', 'Mọi tên miền và URL ngoài danh sách công khai'],
  ['admin-route', '<YOUR_ADMIN_ROUTE>', 'Đường dẫn quản trị'],
  ['sheet-url', '<YOUR_SHEET_URL>', 'Link Google Docs, Sheets, Drive, Apps Script'],
  ['sheet-id', '<YOUR_SHEET_ID>', 'Mã Google Sheet'],
  ['sheet-tab', '<YOUR_TAB_ID>', 'Mã tab (gid)'],
  ['bundle-id', '<YOUR_BUNDLE_ID>', 'Bundle ID và App Group'],
  ['repo', '<YOUR_REPO>', 'Đường dẫn repo GitHub'],
  ['app', '<YOUR_APP>', 'Trang app trên App Store'],
  ['polar-org', '<YOUR_POLAR_ORG>', 'Trang tổ chức Polar'],
  ['team-id', '<YOUR_TEAM_ID>', 'Team ID và Key ID của Apple'],
  ['id', '<YOUR_ID>', 'UUID và dãy số dài'],
  ['commit', '<YOUR_COMMIT>', 'Mã commit và chuỗi hex'],
  ['prompt-id', '<PROMPT_ID>', 'Mã prompt nội bộ'],
  ['local-path', '<YOUR_LOCAL_PATH>', 'Đường dẫn trên máy cá nhân'],
];
