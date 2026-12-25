import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { build } from 'esbuild';
import { TEXT, announce } from '../worker/seo.ts';

// Chạy qua cổng thật với D1 trong bộ nhớ và đúng các file trong site/.
const ORIGIN = 'https://shday.app';
const SECRET = 'NOI-DUNG-TRA-PHI';
const site = (name) => readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8');
const bundle = (await build({ entryPoints: [new URL('../worker/gateway.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', target: 'es2022', logLevel: 'silent' })).outputFiles[0].text;
const FILES = { '/site/': 'index.html', '/site/korean-course': 'korean-course.html', '/404': '404.html' };
const unescape = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

async function setup(t, { polar = 50000 } = {}) {
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async () => (polar ? Response.json({ items: [{ id: 'plan', name: '1 hour', metadata: { app: 'super-prompt', rental_hours: 1 }, prices: [{ amount_type: 'fixed', price_amount: polar, price_currency: 'vnd' }] }] }) : new Response('{}', { status: 503 })));
  const sqlite = new DatabaseSync(':memory:');
  for (const name of readdirSync(new URL('../migrations/', import.meta.url)).filter((file) => /^00(?:19|20|31|33)_super_prompt/.test(file)).sort()) sqlite.exec(readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8'));
  sqlite.exec("INSERT INTO prompt_sources (id, label, kind, locator_hash) VALUES ('general', 'Chung', 'prompts', 'x')");
  const prompt = sqlite.prepare(`INSERT INTO prompts (id, source_id, topic_id, title, summary, preview_text, sanitized_body, source_hash, risk_level, publish_status, created_at, updated_at) VALUES (?, 'general', 'ui', ?, ?, 'x', ?, ?, 'low', ?, 1, ?)`);
  prompt.run('a', 'Prompt <A> $& "x"', '</script><b>Tóm tắt', SECRET, 'a'.repeat(64), 'approved', 1_790_000_000);
  prompt.run('b', 'Chờ duyệt', 'ẩn', SECRET, 'b'.repeat(64), 'review_required', 1_799_999_999);
  const lesson = sqlite.prepare(`INSERT INTO korean_lessons (lesson_id, slug, title, level, topic, summary_preview, content_markdown, price_vnd, polar_product_id, status, sync_status, position, updated_at) VALUES (?, ?, ?, 'TOPIK 1', 'Nhập môn', ?, ?, 200000, ?, ?, 'synced', ?, ?)`);
  lesson.run('KR-1', 'bai-1', 'Bài 1: "Hangul" & <한글>', 'Tóm tắt $1 </script><img src=x>', SECRET, 'p1', 'published', 1, 1_795_000_000);
  lesson.run('KR-2', 'bai-2', 'Bài nháp', 'Tóm tắt nháp', SECRET, 'p2', 'draft', 2, 1_796_000_000);
  lesson.run('KR-3', 'bai-3', 'Bài đã gỡ', 'Tóm tắt gỡ', SECRET, 'p3', 'archived', 3, 1_797_000_000);
  const statement = (sql, values = []) => ({ bind: (...next) => statement(sql, next), first: async () => sqlite.prepare(sql).get(...values) ?? null, all: async () => ({ results: sqlite.prepare(sql).all(...values) }), run: async () => sqlite.prepare(sql).run(...values) });
  const mode = { down: false };
  const env = { PINNOTE_DB: { prepare: (sql) => { if (mode.down) throw new Error('D1'); return statement(sql); } }, POLAR_ACCESS_TOKEN: 'x', POLAR_ENV: 'production',
    ASSETS: { fetch: async (request) => { const name = FILES[new URL(request.url).pathname]; return name ? new Response(site(name), { headers: { 'content-type': 'text/html; charset=utf-8', etag: '"tinh"', 'content-security-policy': "script-src 'self'" } }) : new Response('', { status: 404 }); } } };
  const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(`${bundle}\n//${Math.random()}`).toString('base64')}`);
  const get = async (path, method = 'GET', headers = {}) => { const res = await worker.fetch(new Request(ORIGIN + path, { method, headers }), env, {}); return { status: res.status, headers: res.headers, text: await res.text() }; };
  return { get, mode, sqlite, env, worker };
}
const one = (html, pattern) => { const found = [...html.matchAll(pattern)]; assert.equal(found.length, 1, String(pattern)); return unescape(found[0][1]); };
const headOf = (html) => ({
  title: one(html, /<title>([^<]*)<\/title>/g), description: one(html, /<meta name="description" content="([^"]*)">/g), canonical: one(html, /<link rel="canonical" href="([^"]*)">/g),
  og: Object.fromEntries([...html.matchAll(/<meta property="(og:[^"]+)" content="([^"]*)">/g)].map(([, key, value]) => [key, unescape(value)])),
  ld: JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]),
});

test('sitemap: trang công khai và bài published, lastmod theo updated_at; Publish và Archive có hiệu lực ngay', async (t) => {
  const { get, sqlite } = await setup(t);
  const read = async () => { const res = await get('/sitemap.xml'); return { ...res, urls: [...res.text.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map(([, loc, at]) => [loc.slice(ORIGIN.length), at]) }; };
  const first = await read();
  assert.deepEqual([first.status, first.headers.get('content-type'), first.headers.get('cache-control')], [200, 'application/xml; charset=utf-8', 'public, max-age=0, must-revalidate']);
  assert.ok(first.text.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  const at = (sec) => new Date(sec * 1000).toISOString();
  assert.deepEqual(first.urls, [['/', at(1_790_000_000)], ['/korean-course', at(1_795_000_000)], ['/rental-policy', undefined], ['/refund-request', undefined], ['/korean-course/bai-1', at(1_795_000_000)]]);
  sqlite.exec("UPDATE korean_lessons SET status = 'published' WHERE slug = 'bai-2'; UPDATE korean_lessons SET status = 'archived' WHERE slug = 'bai-1'");
  assert.deepEqual((await read()).urls.slice(4), [['/korean-course/bai-2', at(1_796_000_000)]]);
});

test('D1 lỗi: sitemap và trang bài báo 503, trang chủ vẫn mở bằng bản tĩnh', async (t) => {
  const { get, mode } = await setup(t);
  mode.down = true;
  assert.deepEqual([(await get('/sitemap.xml')).status, (await get('/korean-course/bai-1')).status], [503, 503]);
  const home = await get('/');
  assert.deepEqual([home.status, home.text], [200, site('index.html')]);
});

test('trang chủ: meta, giá, JSON-LD khớp dữ liệu thật; FAQ có thật trên trang ở cả hai ngôn ngữ', async (t) => {
  const { get } = await setup(t);
  const { status, headers, text } = await get('/');
  const { title, description, canonical, og, ld } = headOf(text);
  assert.deepEqual([status, canonical, og['og:url'], og['og:title'], og['og:description']], [200, `${ORIGIN}/`, `${ORIGIN}/`, title, description]);
  assert.equal(title, 'Kho prompt AI thực chiến, 50.000 VND / 1 giờ | Super Prompt');
  assert.match(text, /<html lang="vi">[\s\S]*<h1>Kho prompt AI thực chiến cho lập trình<\/h1>/);
  assert.match(description, /^Kho 1 prompt AI thực chiến cho lập trình .* Thuê 1 giờ giá 50\.000 VND, .*hoàn tiền rõ ràng\.$/);
  assert.deepEqual([headers.get('etag'), headers.get('content-security-policy')], [null, "script-src 'self'"]);
  const [app, faq] = ld['@graph'];
  assert.deepEqual([app['@type'], app.offers['@type'], app.offers.price, app.offers.priceCurrency, faq['@type'], faq.mainEntity.length], ['SoftwareApplication', 'Offer', '50000', 'VND', 'FAQPage', 4]);
  // Người dùng trình duyệt tiếng Anh vẫn nhận bản tiếng Anh. FAQ trong JSON-LD luôn cùng chữ với trang.
  const english = await get('/', 'GET', { 'accept-language': 'en-US,en;q=0.9,vi;q=0.8' });
  assert.match(english.text, /<html lang="en">[\s\S]*<h1>Working prompts for AI coding<\/h1>/);
  assert.equal(english.headers.get('vary'), 'Accept-Language');
  for (const [page, first] of [[text, 'Một lần trả mở được gì?'], [english.text, 'What does one payment open?']]) {
    const { mainEntity } = headOf(page).ld['@graph'][1];
    assert.equal(mainEntity[0].name, first);
    for (const { name, acceptedAnswer } of mainEntity) for (const line of [name, acceptedAnswer.text]) assert.ok(page.includes(`>${line}</`), line);
  }
  const words = site('sp/common.js');
  for (const [key, [en, vi]] of Object.entries(TEXT)) assert.ok(words.includes(`    ${key}: ['${en}', '${vi}'],`), key);
  assert.ok(text.includes('<b>Prompt &lt;A&gt; $&amp; &quot;x&quot;</b>') && !text.includes('Chờ duyệt') && !text.includes(SECRET));
  const boot = JSON.parse(text.match(/<script type="application\/json" id="boot">(.*?)<\/script>/s)[1]);
  assert.deepEqual([boot.total, boot.prompts.map(({ id }) => id), boot.plans[0].amount], [1, ['a'], 50000]);
});

test('Polar không trả lời thì trang chủ không ghi giá, không đoán', async (t) => {
  const { get } = await setup(t, { polar: 0 });
  const { title, description, ld } = headOf((await get('/')).text);
  assert.ok(!/VND/.test(title + description) && !('offers' in ld['@graph'][0]));
});

test('trang bài học: Course, Offer 200000 VND, xem trước có trong HTML, không lộ nội dung trả phí', async (t) => {
  const { get } = await setup(t);
  const { status, text } = await get('/korean-course/bai-1');
  const { title, description, canonical, og, ld } = headOf(text);
  const url = `${ORIGIN}/korean-course/bai-1`;
  assert.deepEqual([status, title, canonical, og['og:url']], [200, 'Bài 1: "Hangul" & <한글> | Khóa tiếng Hàn', url, url]);
  assert.match(description, /^Tóm tắt \$1 .* Thuê 1 giờ giá 200\.000 VND\.$/);
  assert.deepEqual([ld['@type'], ld.isAccessibleForFree, ld.educationalLevel, ld.about, ld.dateModified, ld.offers.price, ld.offers.priceCurrency, ld.offers.availability],
    ['Course', false, 'TOPIK 1', 'Nhập môn', new Date(1_795_000_000_000).toISOString(), '200000', 'VND', 'https://schema.org/InStock']);
  assert.ok(text.includes('<p class="body">Tóm tắt $1 &lt;/script&gt;&lt;img src=x&gt;</p>'));
  assert.ok(!text.includes(SECRET) && !text.includes('<img') && !text.includes('Tóm tắt nháp'));
  assert.equal((await get('/korean-course/bai-1', 'HEAD')).text, '');
  const list = await get('/korean-course');
  const listHead = headOf(list.text);
  assert.deepEqual([listHead.title, listHead.canonical, listHead.ld.itemListElement.map((item) => item.url)], ['Khóa học tiếng Hàn online theo từng bài | ShDay', `${ORIGIN}/korean-course`, [url]]);
  assert.match(listHead.description, /^1 bài học tiếng Hàn .* 200\.000 VND mỗi bài\.$/);
  assert.ok(site('sp/korean.js').includes(`'${listHead.title}'`));
  assert.ok(list.status === 200 && list.text.includes('href="/korean-course/bai-1"') && !list.text.includes('bai-2') && !list.text.includes(SECRET));
});

test('bài nháp, bài đã gỡ và địa chỉ sai đều 404 giống nhau, noindex; dấu / cuối chuyển hướng', async (t) => {
  const { get } = await setup(t);
  const [draft, archived, wrong, bad] = await Promise.all(['bai-2', 'bai-3', 'khong-co', 'BAI-1'].map((slug) => get(`/korean-course/${slug}`)));
  for (const res of [draft, archived, wrong, bad]) assert.deepEqual([res.status, res.headers.get('x-robots-tag'), res.text === draft.text], [404, 'noindex', true]);
  assert.ok(!/Bài nháp|Bài đã gỡ/.test(draft.text) && !draft.text.includes(SECRET));
  const slash = await get('/korean-course/bai-1/');
  assert.deepEqual([slash.status, slash.headers.get('location')], [308, '/korean-course/bai-1']);
});

test('robots.txt đúng luật và trỏ tới sitemap', () => {
  const lines = site('robots.txt').trim().split('\n');
  for (const path of ['/', '/korean-course', '/korean-course/*', '/rental-terms', '/assets/*']) assert.ok(lines.includes(`Allow: ${path}`), path);
  assert.deepEqual(lines.filter((line) => line.startsWith('Disallow')).map((line) => line.slice(10)), ['/api/', '/account', '/super-prompt-admin', '/admin-*', '/orangev2']);
  assert.equal(lines.at(-1), `Sitemap: ${ORIGIN}/sitemap.xml`);
});

test('IndexNow: chỉ gửi bài vừa đổi, không gửi bài nháp; lỗi mạng không ném ra ngoài; khóa đọc được ở gốc', async (t) => {
  const { get, env } = await setup(t);
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => { sent.push([String(input), JSON.parse(init.body)]); return new Response(null, { status: 202 }); });
  await announce(env.PINNOTE_DB, 1_800_000_000);
  assert.equal(sent.length, 0);
  await announce(env.PINNOTE_DB, 1_796_000_000);
  const [[to, body]] = sent;
  assert.deepEqual([to, body.host, body.urlList], ['https://api.indexnow.org/indexnow', 'shday.app', [`${ORIGIN}/korean-course`, `${ORIGIN}/korean-course/bai-3`]]);
  const file = await get(new URL(body.keyLocation).pathname);
  assert.deepEqual([file.status, file.text], [200, body.key]);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('mang'); });
  await announce(env.PINNOTE_DB, 1);
});
