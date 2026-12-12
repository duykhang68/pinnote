#!/usr/bin/env node
/**
 * Core Web Vitals harness for the blog surface (production or local URL).
 * Scenarios: (a) cold load / -> click Blog -> open first article
 *            (b) cold deep-link /blog/<slug>
 * Metrics: FCP, LCP, CLS (session window, hadRecentInput excluded), INP
 * (Event Timing approximation), long tasks >50ms, JS bytes per scenario,
 * localStorage parse proxy timing. Median across N runs.
 * Env: BASE_URL (default https://shday.app), RUNS (default 3),
 *      THROTTLE=1 enables CDP Fast-3G + 4x CPU.
 */
import { createRequire } from 'node:module';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = await import('/opt/homebrew/lib/node_modules/playwright/index.mjs'));
}

const BASE = (process.env.BASE_URL || 'https://shday.app').replace(/\/$/, '');
const RUNS = Number(process.env.RUNS || 3);
const THROTTLE = process.env.THROTTLE === '1';
const SLUG = 'cve-vs-cwe-va-format-ma-dinh-danh-test';

const INIT = `
window.__cwv = { fcp: null, lcp: null, shifts: [], longtasks: [], events: [] };
try {
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__cwv.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      window.__cwv.lcp = e.startTime;
      try {
        const el = e.element;
        window.__cwv.lcpElement = {
          tag: el ? el.tagName : '',
          url: e.url || '',
          startTime: Math.round(e.startTime),
          loadTime: Math.round(e.loadTime || 0),
          size: e.size,
        };
      } catch {}
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__cwv.shifts.push({ value: e.value, startTime: e.startTime, hadRecentInput: e.hadRecentInput }); }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 50) window.__cwv.longtasks.push({ startTime: e.startTime, duration: e.duration }); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 0) window.__cwv.events.push({ name: e.name, duration: e.duration, startTime: e.startTime }); }).observe({ type: 'event', buffered: true });
} catch {}
function clsSessionWindow(shifts) {
  let sessionValue = 0, sessionStart = -1, lastTime = -1, maxWindow = 0, current = 0;
  for (const s of shifts) {
    if (s.hadRecentInput) continue;
    if (lastTime !== -1 && s.startTime - lastTime < 1000 && s.startTime - sessionStart < 5000) {
      current += s.value;
    } else {
      maxWindow = Math.max(maxWindow, current);
      current = s.value; sessionStart = s.startTime;
    }
    lastTime = s.startTime;
  }
  sessionValue = Math.max(maxWindow, current);
  return sessionValue;
}
window.__cls = () => clsSessionWindow(window.__cwv.shifts);
`;

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round(((s[m - 1] + s[m]) / 2) * 10) / 10;
};

async function collect(page, fn) {
  const js = [];
  const onResp = (r) => {
    const u = r.url();
    if (u.endsWith('.js')) {
      const enc = Number(r.headers()['content-encoding'] ? 0 : 0);
      js.push({ url: u.split('/').pop(), size: r.headers()['content-length'] ? Number(r.headers()['content-length']) : 0 });
    }
  };
  page.on('response', onResp);
  const t0 = Date.now();
  const extra = await fn();
  const elapsed = Date.now() - t0;
  await page.waitForTimeout(800);
  const vitals = await page.evaluate(() => ({
    fcp: window.__cwv?.fcp,
    lcp: window.__cwv?.lcp,
    lcpElement: window.__cwv?.lcpElement || null,
    cls: window.__cls ? window.__cls() : null,
    longtasks: window.__cwv?.longtasks?.length ?? 0,
    longtaskTotal: Math.round((window.__cwv?.longtasks || []).reduce((s, e) => s + e.duration, 0)),
    inpApprox: window.__cwv?.events?.length ? Math.round(Math.max(...window.__cwv.events.map((e) => e.duration))) : null,
    overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    lsParseMs: (() => {
      const raw = localStorage.getItem('pinnote_admin_state_v1');
      if (!raw) return { bytes: 0, ms: 0 };
      const times = [];
      for (let i = 0; i < 5; i++) { const a = performance.now(); JSON.parse(raw); times.push(performance.now() - a); }
      times.sort((x, y) => x - y);
      return { bytes: raw.length, ms: Math.round(times[2] * 10) / 10 };
    })(),
    mainJsBytes: performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js')).reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0),
  }));
  page.off('response', onResp);
  return { elapsed, ...vitals, ...extra };
}

async function runScenario(browser, scenario, viewport, throttle) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  if (throttle) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  let result;
  if (scenario === 'deep-link') {
    result = await collect(page, async () => {
      await page.goto(`${BASE}/blog/${SLUG}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.locator('article, h1').first().waitFor({ timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(1500);
      return {};
    });
  } else {
    result = await collect(page, async () => {
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForTimeout(2000);
      const blogNav = page.locator('a[href="/blog"], button:has-text("Blog"), a:has-text("Blog")').first();
      const tBlog = Date.now();
      await blogNav.click({ timeout: 15000 });
      await page.locator('#blog-posts').waitFor({ timeout: 60000 }).catch(() => {});
      const blogMs = Date.now() - tBlog;
      const tArticle = Date.now();
      await page.locator('#blog-posts a, #blog-posts button').first().click({ timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(2500);
      return { toBlogMs: blogMs, toArticleMs: Date.now() - tArticle };
    });
  }
  await ctx.close();
  return result;
}

const browser = await chromium.launch();
const configs = [
  { name: '390 unthrottled', viewport: { width: 390, height: 844 }, throttle: false },
  { name: '1280 unthrottled', viewport: { width: 1280, height: 900 }, throttle: false },
  ...(THROTTLE ? [
    { name: '390 Fast3G+4xCPU', viewport: { width: 390, height: 844 }, throttle: true },
    { name: '1280 Fast3G+4xCPU', viewport: { width: 1280, height: 900 }, throttle: true },
  ] : []),
];

for (const cfg of configs) {
  for (const scenario of ['home-to-article', 'deep-link']) {
    const runs = [];
    for (let i = 0; i < RUNS; i += 1) {
      try {
        runs.push(await runScenario(browser, scenario, cfg.viewport, cfg.throttle));
      } catch (err) {
        console.log(`ERROR ${cfg.name} ${scenario} run${i + 1}: ${err.message.split('\n')[0]}`);
      }
    }
    if (runs.length === 0) continue;
    const med = (k) => median(runs.map((r) => r[k] ?? 0));
    console.log(`\n== ${cfg.name} · ${scenario} · n=${runs.length} ==`);
    console.log(`FCP ${Math.round(med('fcp'))}ms · LCP ${Math.round(med('lcp'))}ms · CLS ${med('cls').toFixed(3)} · INP(approx) ${med('inpApprox')}ms · longtasks ${med('longtasks')} (${med('longtaskTotal')}ms) · JS transfer ${Math.round(med('mainJsBytes') / 1024)}KB · lsBytes ${med('bogus') || runs[0].lsParseMs.bytes} lsParse ${runs[0].lsParseMs.ms}ms · overflowX ${runs.some((r) => r.overflowX)}${runs[0].toBlogMs ? ` · toBlog ${med('toBlogMs')}ms · toArticle ${med('toArticleMs')}ms` : ''}`);
    const el = runs.map((r) => r.lcpElement).filter(Boolean).pop();
    if (el) console.log(`  LCP element: ${el.tag} ${el.url ? el.url.split('/').pop() : ''} start=${el.startTime}ms load=${el.loadTime}ms size=${el.size}`);
  }
}
await browser.close();
