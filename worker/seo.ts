/**
 * SEO của phần công khai: `/sitemap.xml`, trang chủ, `/korean-course` và `/korean-course/<slug>`.
 *
 * - Thẻ meta, JSON-LD và phần xem trước nằm sẵn trong HTML, lấy từ D1 lúc trả trang. robots.txt chặn /api/, nên Googlebot
 *   chạy JS cũng không gọi được API: dữ liệu công khai đi kèm trong `#boot` để trang vẽ lại đúng nội dung đó.
 * - Không câu SQL nào ở đây đọc `content_markdown` hay `sanitized_body`.
 * - Không lưu đệm: Publish hoặc Archive trong trang quản trị có hiệu lực ngay ở lần đọc sau, không cần xóa cache.
 *
 * Edge-rendered SEO layer. Only public preview fields are ever read, and nothing is cached, so publishing shows up at once.
 */
import { SELLABLE } from './koreanLessons.ts';
import { type Database, type Plan, type SuperPromptEnv, loadPlans } from './superPrompt.ts';

const ORIGIN = 'https://shday.app';
const COURSE = '/korean-course';
const SITEMAP = '/sitemap.xml';
/** Số thẻ dựng sẵn trên trang chủ, bằng ROWS trong site/sp/app.js. */
const ROWS = 12;
/** Polar trả lời chậm hơn mức này thì trang chủ không chờ, và không ghi giá. */
const PLAN_WAIT = 1500;
const COURSE_URL = /^\/korean-course\/([^/]+)(\/?)$/;
const LESSON_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isSeoPath = (pathname: string): boolean => pathname === '/' || pathname === SITEMAP || pathname === COURSE || COURSE_URL.test(pathname);

type Assets = { fetch(request: Request): Promise<Response> };
type Env = SuperPromptEnv & { ASSETS: Assets };

const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** JSON đặt trong thẻ script: chữ trong bài không đóng được thẻ. */
const data = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const iso = (sec: number): string => new Date(sec * 1000).toISOString();
const short = (text: string, max: number): string => { const chars = Array.from(text.replace(/\s+/g, ' ').trim()); return chars.length <= max ? chars.join('') : `${chars.slice(0, max - 1).join('').trimEnd()}…`; };
const vnd = (amount: number): string => `${String(amount).replace(/\B(?=(?:\d{3})+$)/g, '.')} VND`;

// --- Dữ liệu công khai ---

interface Lesson { slug: string; title: string; level: string; topic: string; summary: string; price: number; hours: number; drm: number; onSale: number; updated: number }
const lessonsOf = async (db: Database): Promise<Lesson[]> => (await db.prepare(
  `SELECT l.slug, l.title, l.level, l.topic, l.summary_preview AS summary, l.price_vnd AS price, l.duration_hours AS hours, l.drm_enabled AS drm, (${SELLABLE}) AS onSale, l.updated_at AS updated
   FROM korean_lessons l WHERE l.status = 'published' ORDER BY l.position, l.lesson_id LIMIT 500`
).bind().all<Lesson>()).results;
/** Đúng dạng `/api/korean/lessons` trả cho khách chưa thuê. */
const forPage = ({ updated: _updated, drm, onSale, ...lesson }: Lesson): Record<string, unknown> => ({ ...lesson, drm: drm === 1, onSale: onSale === 1, expiresAt: null, pending: false, refunded: false, open: false });
const newest = (lessons: Lesson[]): number | null => (lessons.length ? Math.max(...lessons.map(({ updated }) => updated)) : null);

interface Prompt { id: string; topic: string; topicEn: string; topicVi: string; title: string; summary: string }
const libraryOf = async (db: Database): Promise<{ total: number; updated: number | null } | null> =>
  db.prepare("SELECT COUNT(*) AS total, MAX(updated_at) AS updated FROM prompts WHERE publish_status = 'approved'").bind().first();

/** Cùng thứ tự với `/api/super-prompt/catalog`. */
const firstPrompts = async (db: Database): Promise<Prompt[]> => (await db.prepare(
  `SELECT p.id, p.topic_id AS topic, t.name_en AS topicEn, t.name_vi AS topicVi, p.title, p.summary FROM prompts p JOIN prompt_topics t ON t.id = p.topic_id
   WHERE p.publish_status = 'approved' ORDER BY t.position, p.position LIMIT ${ROWS}`
).bind().all<Prompt>()).results;

// --- Sitemap ---

async function sitemap(db: Database | undefined): Promise<Response> {
  try {
    if (!db) throw new Error('NO_DATABASE');
    const [lessons, library] = await Promise.all([lessonsOf(db), libraryOf(db)]);
    // Trang tĩnh không có ngày sửa đáng tin thì không ghi lastmod.
    const pages: Array<[string, number | null]> = [
      ['/', library?.updated ?? null], [COURSE, newest(lessons)], ['/rental-policy', null], ['/refund-request', null],
      ...lessons.map((lesson): [string, number] => [`${COURSE}/${lesson.slug}`, lesson.updated]),
    ];
    const urls = pages.map(([path, updated]) => `  <url><loc>${esc(ORIGIN + path)}</loc>${updated ? `<lastmod>${iso(updated)}</lastmod>` : ''}</url>`);
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', 'x-content-type-options': 'nosniff' } });
  } catch (error) {
    // Báo lỗi tạm thời để Google giữ bản cũ; sitemap thiếu bài sẽ bị hiểu là bài đã gỡ.
    console.error('[seo] sitemap', error instanceof Error ? error.message : 'error');
    return new Response('Sitemap unavailable', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '300' } });
  }
}

// --- Dựng trang ---

interface Head { title: string; description: string; url: string; image: string; alt: string; type: string; graph?: unknown }

function put(html: string, from: string | RegExp, to: string): string {
  let found = false;
  const next = html.replace(from, () => { found = true; return to; });
  if (!found) throw new Error(`MARKER_MISSING ${String(from).slice(0, 40)}`);
  return next;
}
function withHead(html: string, head: Head): string {
  const og: Array<[string, string, string]> = [
    ['property', 'og:type', head.type], ['property', 'og:site_name', 'ShDay'], ['property', 'og:locale', 'vi_VN'], ['property', 'og:title', head.title], ['property', 'og:description', head.description],
    ['property', 'og:url', head.url], ['property', 'og:image', ORIGIN + head.image], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['property', 'og:image:alt', head.alt],
    ['name', 'twitter:card', 'summary_large_image'],
  ];
  const extra = og.map(([key, name, content]) => `<meta ${key}="${name}" content="${esc(content)}">`);
  if (head.graph) extra.push(`<script type="application/ld+json">${data(head.graph)}</script>`);
  let out = put(html, /<title>[^<]*<\/title>/, `<title>${esc(head.title)}</title>`);
  out = put(out, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(head.description)}">`);
  out = put(out, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(head.url)}">`);
  return put(out, '</head>', `${extra.join('\n')}\n</head>`);
}
const withBoot = (html: string, value: unknown): string => put(html, '<script src="/sp/common.js', `<script type="application/json" id="boot">${data(value)}</script>\n<script src="/sp/common.js`);

const provider = { '@type': 'Organization', name: 'ShDay', url: `${ORIGIN}/` };
/** Khối "Common questions" ở site/index.html, nguyên văn. Google chỉ chấp nhận FAQPage khi chữ có thật trên trang. */
export const FAQ: ReadonlyArray<readonly [string, string]> = [
  ['What does one payment open?', 'The one prompt you choose, for 1 hour, in the browser you paid from. The countdown starts when payment is confirmed.'],
  ['Can I get a refund?', 'Access opens as soon as you pay, so time already viewed is not refunded. We review a refund when a fault on our side stopped you from reading, or when you were charged twice.'],
  ['Do I need an account?', 'No. You can read previews and rent without an account.'],
  ['How often is the list updated?', 'In real time. A prompt appears here as soon as it is approved.'],
];

async function plansSoon(env: Env): Promise<Plan[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), PLAN_WAIT); });
  try { return await Promise.race([loadPlans(env), late]); } catch (error) {
    console.error('[seo] plans', error instanceof Error ? error.message : 'error');
    return null;
  } finally { clearTimeout(timer); }
}

async function home(html: string, db: Database, env: Env): Promise<string> {
  const [library, prompts, plans] = await Promise.all([
    libraryOf(db),
    firstPrompts(db),
    plansSoon(env),
  ]);
  const total = library?.total ?? 0;
  const plan = plans?.[0]?.currency === 'VND' ? plans[0] : null;
  const url = `${ORIGIN}/`;
  const description = `Kho ${total} prompt thực chiến, cập nhật theo thời gian thực. ${plan ? `Thuê ${plan.hours} giờ giá ${vnd(plan.amount)}` : 'Thuê theo giờ'}, xem trước miễn phí, chính sách hoàn tiền rõ ràng.`;
  const app = {
    '@type': 'SoftwareApplication', '@id': `${url}#app`, name: 'Super Prompt', url, description, image: `${ORIGIN}/sp/og-home.png`, applicationCategory: 'DeveloperApplication', operatingSystem: 'Web', inLanguage: ['vi', 'en'], provider,
    ...(library?.updated ? { dateModified: iso(library.updated) } : {}),
    ...(plan ? { offers: { '@type': 'Offer', name: `${plan.hours} giờ, một prompt`, price: String(plan.amount), priceCurrency: plan.currency, availability: `https://schema.org/${total ? 'InStock' : 'OutOfStock'}`, url } } : {}),
  };
  const faq = { '@type': 'FAQPage', '@id': `${url}#faq`, inLanguage: 'en', mainEntity: FAQ.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) };
  let out = withHead(html, {
    title: `Super Prompt: kho prompt thực chiến${plan ? `, ${vnd(plan.amount)} / ${plan.hours} giờ` : ''}`, description, url, image: '/sp/og-home.png', alt: 'Super Prompt', type: 'website',
    graph: { '@context': 'https://schema.org', '@graph': [app, faq] },
  });
  if (!prompts.length) return out;
  const tiles = prompts.map((prompt) => `<div class="tile"><span class="kind">${esc(prompt.topicEn)}</span><b>${esc(prompt.title)}</b><span class="sum">${esc(prompt.summary)}</span></div>`);
  out = put(out, '<section class="offer" id="offer"></section>', `<section class="offer" id="offer"><div class="offer-head"><h2>Prompts for rent</h2></div><div class="grid">${tiles.join('')}</div></section>`);
  return withBoot(out, { prompts, total, plans });
}

const labelOf = (lesson: Lesson): string => [lesson.topic, lesson.level].filter(Boolean).join(' · ');
const hoursEn = (n: number): string => `${n} ${n === 1 ? 'hour' : 'hours'}`;

function course(html: string, lessons: Lesson[]): string {
  const tiles = lessons.map((lesson) => `<a class="tile" href="${COURSE}/${esc(lesson.slug)}"><span class="kind">${esc(labelOf(lesson))}</span><b>${esc(lesson.title)}</b><span class="sum">${esc(lesson.summary)}</span><span class="tag"><span class="cost">${vnd(lesson.price)} / ${hoursEn(lesson.hours)}</span></span></a>`);
  const out = put(html, '<main class="flow wrap" id="home"></main>', `<main class="flow wrap" id="home"><h1>Korean course</h1><p class="lead">Rent one lesson at a time. Each payment opens only that lesson.</p><div class="grid lessons">${tiles.join('')}</div></main>`);
  return withBoot(out, lessons.map(forPage));
}

function lessonPage(html: string, lesson: Lesson): string {
  const url = `${ORIGIN}${COURSE}/${lesson.slug}`;
  const price = `Thuê ${lesson.hours} giờ giá ${vnd(lesson.price)}.`;
  const description = [short(lesson.summary || lesson.title, 158 - price.length), price].join(' ');
  const graph = {
    '@context': 'https://schema.org', '@type': 'Course', '@id': `${url}#course`, name: lesson.title, description: lesson.summary || lesson.title, url, image: `${ORIGIN}/sp/og-korean.png`, inLanguage: 'vi', isAccessibleForFree: false,
    dateModified: iso(lesson.updated), provider, ...(lesson.topic ? { about: lesson.topic } : {}), ...(lesson.level ? { educationalLevel: lesson.level } : {}),
    offers: { '@type': 'Offer', price: String(lesson.price), priceCurrency: 'VND', availability: `https://schema.org/${lesson.onSale === 1 ? 'InStock' : 'OutOfStock'}`, category: 'Paid', url },
  };
  let out = withHead(html, { title: `${lesson.title} | Khóa tiếng Hàn`, description, url, image: '/sp/og-korean.png', alt: lesson.title, type: 'article', graph });
  out = put(out, '<main class="flow wrap" id="home"></main>', '<main class="flow wrap" id="home" hidden></main>');
  out = put(out, '<article class="reader wrap" id="reader" hidden></article>',
    `<article class="reader wrap" id="reader"><a class="backlink" href="${COURSE}">← Back to the list</a><h1>${esc(lesson.title)}</h1><p class="lead">${esc(labelOf(lesson))}</p><h2>Preview</h2><p class="body">${esc(lesson.summary)}</p>`
    + `<section class="buy"><h2>Rent this lesson</h2><div class="plans"><div class="plan"><b>${hoursEn(lesson.hours)}</b><span class="price">${vnd(lesson.price)}</span></div></div></section></article>`);
  return withBoot(out, [forPage(lesson)]);
}

/** Trang của phần công khai có SEO dựng sẵn. Trả null thì cổng phục vụ như trước (file tĩnh). */
export async function seoPage(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const { pathname } = url;
  const db = env.PINNOTE_DB;
  const reply = (body: string, init: ResponseInit): Response => new Response(request.method === 'HEAD' ? null : body, init);
  if (pathname === SITEMAP) {
    const res = await sitemap(db);
    return reply(await res.text(), { status: res.status, headers: res.headers });
  }
  const one = COURSE_URL.exec(pathname);
  if (one?.[2]) return new Response(null, { status: 308, headers: { location: `${COURSE}/${one[1]}${url.search}` } });
  const slug = one ? (LESSON_SLUG.test(one[1]) ? one[1] : '') : null;

  // Không chuyển tiếp If-None-Match: HTML này đổi theo D1, ETag của file tĩnh không còn đúng.
  const page = await env.ASSETS.fetch(new Request(new URL(pathname === '/' ? '/site/' : `/site${COURSE}`, url.origin)));
  if (!page.ok) return slug === null ? null : reply('Unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const html = await page.text();
  const headers = new Headers(page.headers);
  for (const name of ['etag', 'last-modified', 'content-length']) headers.delete(name);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'public, max-age=0, must-revalidate');
  try {
    if (!db) throw new Error('NO_DATABASE');
    if (pathname === '/') return reply(await home(html, db, env), { headers });
    const lessons = await lessonsOf(db);
    if (slug === null) return reply(course(html, lessons), { headers });
    const lesson = lessons.find((item) => item.slug === slug);
    if (lesson) return reply(lessonPage(html, lesson), { headers });
    // Bài nháp, bài đã gỡ và địa chỉ sai trả lời giống hệt nhau. Vẫn là trang khóa học, để người đang thuê bài vừa gỡ đọc hết giờ.
    headers.set('cache-control', 'no-store');
    headers.set('x-robots-tag', 'noindex');
    return reply(course(html, lessons), { status: 404, headers });
  } catch (error) {
    console.error('[seo]', pathname, error instanceof Error ? error.message : 'error');
    // Trang có sẵn từ trước vẫn mở được bằng file tĩnh. Trang của một bài thì báo lỗi tạm thời, không báo 404.
    if (slug === null) return reply(html, { headers });
    return reply('Unavailable', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '300' } });
  }
}
