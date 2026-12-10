#!/usr/bin/env node
/**
 * Build AIBLOG thành site tĩnh trong aiblog/dist.
 *
 * Chạy: node aiblog/build.mjs
 * Đổi domain: AIBLOG_SITE_URL=https://aiblog.shday.vn node aiblog/build.mjs
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_URL, absoluteUrl, localePath } from './lib/config.mjs';
import { collectTags, loadPosts } from './lib/content.mjs';
import {
  defaultOgSvg,
  aboutPage,
  homePage,
  notFoundPage,
  ogSvg,
  postPage,
  postsPage,
  robotsTxt,
  rssFeed,
  searchIndex,
  searchPage,
  sitemapXml,
  tagPage,
  tagsPage,
} from './lib/templates.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const contentDir = path.join(root, 'content', 'posts');
const staticDir = path.join(root, 'static');
const dist = path.join(root, 'dist');
const locales = ['vi', 'en'];

function write(relativePath, content) {
  const target = path.join(dist, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content, 'utf8');
}

function copyStatic(name) {
  const source = path.join(staticDir, name);
  if (!existsSync(source)) throw new Error(`Thiếu file tĩnh: ${source}`);
  const target = path.join(dist, 'assets', name);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(source, target);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function sitemapEntries(posts, tags) {
  const newest = posts.reduce((value, post) => (post.date > value ? post.date : value), posts[0]?.date || new Date().toISOString().slice(0, 10));
  const entries = [];
  const push = (base, options = {}) => {
    entries.push({
      path: localePath('vi', base),
      lastmod: options.lastmod || newest,
      changefreq: options.changefreq || 'weekly',
      priority: options.priority || '0.6',
      alternates: [
        { hreflang: 'vi', path: localePath('vi', base) },
        { hreflang: 'en', path: localePath('en', base) },
        { hreflang: 'x-default', path: localePath('vi', base) },
      ],
    });
    entries.push({
      path: localePath('en', base),
      lastmod: options.lastmod || newest,
      changefreq: options.changefreq || 'weekly',
      priority: options.priority || '0.6',
      alternates: [
        { hreflang: 'vi', path: localePath('vi', base) },
        { hreflang: 'en', path: localePath('en', base) },
        { hreflang: 'x-default', path: localePath('vi', base) },
      ],
    });
  };

  push('/', { changefreq: 'daily', priority: '1.0' });
  push('/posts/', { changefreq: 'daily', priority: '0.9' });
  push('/tags/', { changefreq: 'weekly', priority: '0.7' });
  push('/about/', { changefreq: 'monthly', priority: '0.5' });
  for (const tag of tags) {
    push(`/tags/${tag.slug}/`, { lastmod: tag.posts[0]?.date || newest, changefreq: 'weekly', priority: '0.6' });
  }
  for (const post of posts) {
    push(`/posts/${post.slug}/`, { lastmod: post.updated || post.date, changefreq: 'monthly', priority: post.featured ? '0.9' : '0.8' });
  }
  return entries;
}

function main() {
  if (!existsSync(contentDir)) throw new Error(`Không tìm thấy thư mục nội dung: ${contentDir}`);
  const posts = loadPosts(contentDir);
  const tags = collectTags(posts);
  if (posts.length === 0) throw new Error('Không có bài viết nào trong content/posts');

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(path.join(dist, 'assets'), { recursive: true });

  // Trang chủ + danh sách bài + chủ đề + giới thiệu + tìm kiếm.
  write('index.html', homePage(posts, tags, 'vi'));
  write('en/index.html', homePage(posts, tags, 'en'));
  write('posts/index.html', postsPage(posts, 'vi'));
  write('en/posts/index.html', postsPage(posts, 'en'));
  write('tags/index.html', tagsPage(tags, posts, 'vi'));
  write('en/tags/index.html', tagsPage(tags, posts, 'en'));
  write('about/index.html', aboutPage('vi'));
  write('en/about/index.html', aboutPage('en'));
  write('search/index.html', searchPage('vi'));
  write('en/search/index.html', searchPage('en'));
  write('404.html', notFoundPage('vi'));
  write('en/404.html', notFoundPage('en'));

  for (const post of posts) {
    write(`posts/${post.slug}/index.html`, postPage(post, posts, 'vi'));
    write(`en/posts/${post.slug}/index.html`, postPage(post, posts, 'en'));
    write(`assets/og/${post.slug}-vi.svg`, ogSvg(post, 'vi'));
    write(`assets/og/${post.slug}-en.svg`, ogSvg(post, 'en'));
  }

  for (const tag of tags) {
    write(`tags/${tag.slug}/index.html`, tagPage(tag, 'vi'));
    write(`en/tags/${tag.slug}/index.html`, tagPage(tag, 'en'));
  }

  // RSS, sitemap, robots.
  write('rss.xml', rssFeed(posts, 'vi'));
  write('en/rss.xml', rssFeed(posts, 'en'));
  write('sitemap.xml', sitemapXml(sitemapEntries(posts, tags)));
  write('robots.txt', robotsTxt());

  // Search index tĩnh — tải một lần, lọc tại trình duyệt.
  write('assets/search-vi.json', searchIndex(posts, 'vi'));
  write('assets/search-en.json', searchIndex(posts, 'en'));

  // Asset tĩnh.
  copyStatic('styles.css');
  copyStatic('app.js');
  copyStatic('favicon.svg');
  copyStatic('favicon.ico');
  copyFileSync(path.join(staticDir, 'favicon.ico'), path.join(dist, 'favicon.ico'));
  write('assets/og-default-vi.svg', defaultOgSvg('vi'));
  write('assets/og-default-en.svg', defaultOgSvg('en'));

  // Kiểm tra nhanh: không có link nội bộ sai locale, không có /en/en/.
  const htmlFiles = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory)) {
      const full = path.join(directory, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith('.html')) htmlFiles.push(full);
    }
  };
  walk(dist);
  for (const file of htmlFiles) {
    const html = readFileSync(file, 'utf8');
    if (html.includes('/en/en/')) throw new Error(`${file}: phát hiện link /en/en/`);
    if (html.includes('http://aiblog')) throw new Error(`${file}: phát hiện link http:// không an toàn`);
  }

  const size = (directory) =>
    readdirSync(directory).reduce((total, entry) => {
      const full = path.join(directory, entry);
      return total + (statSync(full).isDirectory() ? size(full) : statSync(full).size);
    }, 0);

  console.log('');
  console.log('AIBLOG build xong · build complete');
  console.log(`  Site URL : ${SITE_URL}`);
  console.log(`  Posts    : ${posts.length} (${posts.length * 2} ngôn ngữ)`);
  console.log(`  Tags     : ${tags.length}`);
  console.log(`  HTML     : ${htmlFiles.length} trang`);
  console.log(`  Output   : ${path.relative(process.cwd(), dist)} (${formatBytes(size(dist))})`);
  console.log('');
  console.log('  Kiểm tra nhanh:');
  console.log(`    curl -sI ${absoluteUrl('/')}`);
  console.log(`    curl -s ${absoluteUrl('/sitemap.xml')} | head`);
  console.log('');
}

main();
