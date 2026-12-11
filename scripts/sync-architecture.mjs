#!/usr/bin/env node
/**
 * sync-architecture.mjs — Living ASCII Sitemap generator & sync tool.
 *
 * Reads the real repository (routes, Worker handlers, admin sub-routes,
 * Cloudflare bindings, D1 tables, external pipelines, legacy redirects) and
 * writes a deterministic ASCII sitemap to ./architecture.md plus a bundled
 * snapshot at worker/architecture.generated.ts so the production Worker can
 * serve the same content from D1 without filesystem access.
 *
 * Nothing here is hardcoded route data: every entry comes from a source file.
 * The sitemap BODY is deterministic; only the metadata header (timestamp,
 * commit SHA, mode) changes between runs. `--check` compares the body hash so
 * CI can fail when architecture.md is stale.
 *
 * Usage:
 *   node scripts/sync-architecture.mjs                  # write local/global snapshot
 *   node scripts/sync-architecture.mjs --check          # exit 1 when stale
 *   node scripts/sync-architecture.mjs --stdout         # print, don't write
 *   node scripts/sync-architecture.mjs --mode=INIT_AUTO # metadata label only
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const checkMode = args.includes('--check');
const stdoutMode = args.includes('--stdout');
const modeArg = args.find((a) => a.startsWith('--mode='));
const syncMode = modeArg ? modeArg.slice('--mode='.length).toUpperCase() : 'MANUAL';

const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => existsSync(path.join(root, rel));

/** Stable commit SHA of the working tree (HEAD, short form). */
function commitSha() {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    return sha.slice(0, 12);
  } catch {
    return 'unknown';
  }
}

function stripJsonc(text) {
  // Remove // and /* */ comments outside strings, then trailing commas.
  let out = '';
  let inString = false;
  let quote = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inString) {
      out += ch;
      if (ch === '\\') { out += next ?? ''; i += 1; continue; }
      if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; quote = ch; out += ch; continue; }
    if (ch === '/' && next === '/') { while (i < text.length && text[i] !== '\n') i += 1; out += '\n'; continue; }
    if (ch === '/' && next === '*') { i += 2; while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1; i += 1; continue; }
    out += ch;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}

function uniqueSorted(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Public frontend routes from `buildPathForTabInternal` (seoEngine.ts). */
function scanFrontendRoutes() {
  const src = read('src/lib/seoEngine.ts');
  const start = src.indexOf('function buildPathForTabInternal');
  const end = src.indexOf('\n}', start);
  const block = start >= 0 && end > start ? src.slice(start, end) : '';
  const cases = [];
  const caseRe = /case '([^']+)':([\s\S]*?)(?=\n\s*case |\n\s*default:)/g;
  let m;
  while ((m = caseRe.exec(block))) {
    const body = m[2];
    // First path literal in the case body, template-literal interpolation cut.
    const pathMatch = body.match(/[`'](\/[^`']*)[`']/);
    if (!pathMatch) continue;
    const p = pathMatch[1].split('${')[0].replace(/`/g, '').replace(/\/+$/, '') || '/';
    if (p && p !== '/') cases.push({ tab: m[1], path: p });
  }
  const home = { tab: 'home', path: '/' };
  const adminTabs = new Set(['admin', 'partner-report']);
  return [home, ...cases.filter((c) => c.path !== '/' && !adminTabs.has(c.tab))]
    .sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Admin-tab route prefixes declared in seoEngine (deep links built at runtime
 * from a slug, so the sitemap lists the entry path, not every possible slug).
 */
function scanAdminTabRoutes() {
  const src = read('src/lib/seoEngine.ts');
  const found = [];
  if (/case 'admin':/.test(src)) found.push({ path: '/admin', note: 'slug → /admin/<slug>' });
  if (/case 'partner-report':/.test(src)) found.push({ path: '/partner-report', note: 'slug → /partner-report/<slug>' });
  return found;
}

/** Admin Zone deep links from pushAdminSlug() literals. */
function scanAdminRoutes() {
  const src = read('src/components/AdminZoneView.tsx');
  const slugs = [];
  const re = /pushAdminSlug\('([^']+)'\)/g;
  let m;
  while ((m = re.exec(src))) slugs.push(m[1]);
  return uniqueSorted(slugs).map((slug) => `/admin/${slug}`);
}

/** Worker API routes with methods from the dispatch table. */
function scanWorkerRoutes() {
  if (!exists('worker/index.ts')) return [];
  const lines = read('worker/index.ts').split('\n');
  const routes = [];
  const re = /url\.pathname\s*(?:===|\.startsWith\()\s*'([^']+)'/g;
  lines.forEach((line, index) => {
    let m;
    while ((m = re.exec(line))) {
      const paths = [m[1]];
      // Same line may contain `||`-chained pathname checks.
      const chain = line.slice(m.index);
      const extra = /url\.pathname\s*(?:===|\.startsWith\()\s*'([^']+)'/g;
      let e;
      while ((e = extra.exec(chain))) if (e[1] !== m[1]) paths.push(e[1]);
      const methodMatch = line.match(/request\.method\s*===\s*'([A-Z]+)'/);
      const method = methodMatch ? methodMatch[1] : 'ANY';
      for (const p of uniqueSorted(paths)) {
        routes.push({ method, path: p });
      }
    }
  });
  return routes
    .filter((r, i, arr) => arr.findIndex((x) => x.method === r.method && x.path === r.path) === i)
    .sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

/** Legacy redirects from public/_redirects (SPA catch-all excluded). */
function scanRedirects() {
  if (!exists('public/_redirects')) return [];
  return read('public/_redirects')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/))
    .filter((parts) => parts.length >= 2 && parts[0] !== '/*')
    .map((parts) => ({ from: parts[0], to: parts[1], status: parts[2] ?? '302' }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

/** D1 tables declared in migrations or Worker DDL strings. */
function scanD1Tables() {
  const tables = [];
  const files = exists('migrations')
    ? readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort()
    : [];
  for (const file of files) {
    const sql = read(`migrations/${file}`);
    const re = /CREATE TABLE(?: IF NOT EXISTS)?\s+([a-z0-9_]+)/gi;
    let m;
    while ((m = re.exec(sql))) tables.push(m[1]);
  }
  if (exists('worker/index.ts')) {
    const src = read('worker/index.ts');
    const re = /CREATE TABLE IF NOT EXISTS\s+([a-z0-9_]+)/gi;
    let m;
    while ((m = re.exec(src))) tables.push(m[1]);
  }
  return uniqueSorted(tables);
}

function scanBindings() {
  const result = { d1: [], r2: [], vars: [], project: '' };
  if (!exists('wrangler.jsonc')) return result;
  try {
    const conf = JSON.parse(stripJsonc(read('wrangler.jsonc')));
    result.project = String(conf.name || '');
    result.d1 = (conf.d1_databases ?? []).map((d) => `${d.binding} -> ${d.database_name}`);
    result.r2 = (conf.r2_buckets ?? []).map((b) => `${b.binding} -> ${b.bucket_name}`);
    result.vars = Object.keys(conf.vars ?? {}).sort();
  } catch {
    // A malformed wrangler file is reported in the sitemap as unreadable.
    result.project = 'unreadable wrangler.jsonc';
  }
  return result;
}

function scanGas() {
  if (!exists('gas')) return [];
  return readdirSync(path.join(root, 'gas'))
    .filter((f) => f.endsWith('.gs'))
    .sort()
    .map((file) => {
      const src = read(`gas/${file}`);
      const fns = [...src.matchAll(/function\s+([A-Za-z0-9_]+)\s*\(/g)].map((m) => m[1]);
      return `${file}: ${uniqueSorted(fns).join(', ') || '(no functions)'}`;
    });
}

function scanScripts() {
  try {
    const pkg = JSON.parse(read('package.json'));
    return Object.keys(pkg.scripts ?? {}).sort().map((key) => `${key} = ${pkg.scripts[key]}`);
  } catch {
    return [];
  }
}

function buildBody() {
  const frontend = scanFrontendRoutes();
  const adminRoutes = scanAdminRoutes();
  const adminTabs = scanAdminTabRoutes();
  const workerRoutes = scanWorkerRoutes();
  const redirects = scanRedirects();
  const tables = scanD1Tables();
  const bindings = scanBindings();
  const gas = scanGas();
  const scripts = scanScripts();

  const lines = [];
  lines.push('shday.app — living architecture sitemap');
  lines.push('=======================================');
  lines.push('');
  lines.push('Public frontend routes');
  lines.push('----------------------');
  for (const r of frontend) lines.push(`  ${r.path.padEnd(34)} tab=${r.tab}`);
  lines.push('');
  lines.push('Admin-only routes');
  lines.push('-----------------');
  lines.push('  /admin                             Admin Zone entry (SSO + isAdmin)');
  for (const t of adminTabs.filter((t) => t.path !== '/admin')) {
    lines.push(`  ${t.path.padEnd(34)} ${t.note}`);
  }
  for (const r of adminRoutes) lines.push(`  ${r}`);
  lines.push('');
  lines.push('Worker API routes');
  lines.push('-----------------');
  for (const r of workerRoutes) lines.push(`  ${r.method.padEnd(6)} ${r.path}`);
  lines.push('');
  lines.push('Legacy redirects (public/_redirects)');
  lines.push('------------------------------------');
  for (const r of redirects) lines.push(`  ${r.from} -> ${r.to} (${r.status})`);
  lines.push('');
  lines.push('Cloudflare bindings');
  lines.push('-------------------');
  if (bindings.project) lines.push(`  Pages project: ${bindings.project}`);
  for (const d of bindings.d1) lines.push(`  D1: ${d}`);
  for (const b of bindings.r2) lines.push(`  R2: ${b}`);
  if (bindings.vars.length) lines.push(`  Vars: ${bindings.vars.join(', ')}`);
  lines.push('');
  lines.push('D1 tables (pinnotedb)');
  lines.push('---------------------');
  for (const t of tables) lines.push(`  ${t}`);
  lines.push('');
  lines.push('External pipelines');
  lines.push('------------------');
  for (const g of gas) lines.push(`  ${g}`);
  lines.push('  GitHub Actions: .github/workflows/cloudflare-pages.yml (build + D1 migrations + Pages deploy)');
  lines.push('');
  lines.push('Repository scripts');
  lines.push('------------------');
  for (const s of scripts) lines.push(`  ${s}`);
  lines.push('');
  return lines.join('\n');
}

function buildDocument(body, meta) {
  return [
    '<!-- AUTO-GENERATED by scripts/sync-architecture.mjs — do not edit by hand. -->',
    '<!-- Run `npm run arch:sync` after adding/renaming routes, tables, buckets or integrations. -->',
    '',
    '# PinNote Architecture Sitemap (Living ASCII)',
    '',
    `Last Synced At: ${meta.generatedAt}`,
    `Sync Mode: ${meta.syncMode}`,
    `Commit SHA: ${meta.commitSha}`,
    'Scope: LOCAL + GLOBAL',
    `Content Hash: ${meta.contentHash}`,
    '',
    '## ASCII Sitemap',
    '',
    '```text',
    body.trimEnd(),
    '```',
    '',
  ].join('\n');
}

const body = buildBody();
const contentHash = createHash('sha256').update(body).digest('hex').slice(0, 16);
const meta = {
  generatedAt: new Date().toISOString(),
  syncMode: syncMode === 'INIT_AUTO' ? 'INIT_AUTO' : 'MANUAL',
  commitSha: commitSha(),
  contentHash,
};
const document = buildDocument(body, meta);

if (stdoutMode) {
  process.stdout.write(document);
  process.exit(0);
}

if (checkMode) {
  if (!exists('architecture.md')) {
    console.error('[arch:check] architecture.md is missing — run `npm run arch:sync`.');
    process.exit(1);
  }
  const current = read('architecture.md');
  const currentHash = (current.match(/^Content Hash: ([a-f0-9]+)$/m) ?? [])[1] ?? '';
  if (currentHash !== contentHash) {
    console.error(`[arch:check] architecture.md is stale (hash ${currentHash || 'missing'} != ${contentHash}).`);
    console.error('[arch:check] run `npm run arch:sync` and commit the result.');
    process.exit(1);
  }
  console.log(`[arch:check] OK — sitemap body matches sources (hash ${contentHash}).`);
  process.exit(0);
}

writeFileSync(path.join(root, 'architecture.md'), document);

const generatedTs = [
  '// AUTO-GENERATED by scripts/sync-architecture.mjs — do not edit by hand.',
  `export const ARCHITECTURE_META = ${JSON.stringify(meta, null, 2)} as const;`,
  `export const ARCHITECTURE_MARKDOWN = ${JSON.stringify(document)};`,
  '',
].join('\n');
writeFileSync(path.join(root, 'worker/architecture.generated.ts'), generatedTs);

console.log(`[arch:sync] wrote architecture.md (${document.split('\n').length} lines, hash ${contentHash})`);
console.log('[arch:sync] wrote worker/architecture.generated.ts (production snapshot)');
