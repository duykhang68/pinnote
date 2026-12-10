/**
 * Đọc và kiểm tra cặp bài viết VI/EN. Build sẽ thất bại nếu thiếu một ngôn ngữ
 * hoặc metadata không khớp — đây là cổng song ngữ của AIBLOG.
 */

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseDateParts, readingMinutes, tagSlug } from './config.mjs';
import { countWords, markdownToPlainText, renderMarkdown } from './markdown.mjs';

function parseScalar(raw) {
  const value = raw.trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}

function parseFrontmatter(raw, file) {
  const normalized = raw.replace(/\r\n?/g, '\n');
  if (!normalized.startsWith('---\n')) {
    throw new Error(`${file}: thiếu frontmatter mở đầu bằng ---`);
  }
  const end = normalized.indexOf('\n---\n', 4);
  if (end === -1) throw new Error(`${file}: thiếu dấu --- đóng frontmatter`);
  const header = normalized.slice(4, end);
  const body = normalized.slice(end + 5).trim();
  const data = {};
  for (const line of header.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!match) throw new Error(`${file}: dòng frontmatter không hợp lệ: ${line}`);
    const [, key, value] = match;
    if (key === 'tags') {
      const trimmed = value.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        data.tags = trimmed.slice(1, -1).split(',').map((tag) => parseScalar(tag)).filter(Boolean);
      } else {
        data.tags = trimmed.split(',').map((tag) => parseScalar(tag)).filter(Boolean);
      }
    } else if (key === 'featured') {
      data.featured = /^true$/i.test(value.trim());
    } else {
      data[key] = parseScalar(value);
    }
  }
  return { data, body };
}

function normalizeTags(tags) {
  return (tags || []).map((tag) => String(tag).trim()).filter(Boolean);
}

export function loadPosts(contentDir) {
  const files = readdirSync(contentDir).filter((file) => file.endsWith('.md'));
  const bySlug = new Map();

  for (const file of files) {
    const match = /^(.+)\.(vi|en)\.md$/.exec(file);
    if (!match) throw new Error(`${file}: tên file phải có dạng <slug>.vi.md hoặc <slug>.en.md`);
    const [, slug, locale] = match;
    const fullPath = path.join(contentDir, file);
    const raw = readFileSync(fullPath, 'utf8');
    const { data, body } = parseFrontmatter(raw, file);

    for (const required of ['title', 'description', 'date']) {
      if (!data[required]) throw new Error(`${file}: thiếu trường ${required}`);
    }
    if (!parseDateParts(data.date)) throw new Error(`${file}: date phải là YYYY-MM-DD`);
    if (!Array.isArray(data.tags) || data.tags.length === 0) throw new Error(`${file}: cần ít nhất một tag`);

    const plainText = markdownToPlainText(body);
    const words = countWords(plainText);
    const entry = {
      slug,
      locale,
      title: data.title,
      description: data.description,
      date: data.date,
      updated: data.updated && parseDateParts(data.updated) ? data.updated : data.date,
      tags: normalizeTags(data.tags),
      featured: Boolean(data.featured),
      author: data.author || 'AIBLOG Editorial',
      body,
      html: renderMarkdown(body, { locale }),
      plainText,
      words,
      minutes: readingMinutes(words, locale),
    };

    const existing = bySlug.get(slug) || {};
    existing[locale] = entry;
    bySlug.set(slug, existing);
  }

  const posts = [];
  for (const [slug, pair] of bySlug) {
    if (!pair.vi || !pair.en) {
      const missing = !pair.vi ? 'VI' : 'EN';
      throw new Error(`Bài ${slug} thiếu bản ${missing} — cổng song ngữ chặn build.`);
    }
    if (pair.vi.tags.length !== pair.en.tags.length) {
      throw new Error(`Bài ${slug}: số tag VI (${pair.vi.tags.length}) khác EN (${pair.en.tags.length})`);
    }
    const viTags = [...pair.vi.tags].map((tag) => tag.toLowerCase()).sort();
    const enTags = [...pair.en.tags].map((tag) => tag.toLowerCase()).sort();
    if (viTags.join('|') !== enTags.join('|')) {
      throw new Error(`Bài ${slug}: tag VI và EN phải khớp nhau để dùng chung URL chủ đề.`);
    }
    if (pair.vi.date !== pair.en.date) {
      throw new Error(`Bài ${slug}: ngày xuất bản VI và EN phải khớp nhau.`);
    }
    posts.push({
      slug,
      date: pair.vi.date,
      updated: pair.vi.updated,
      featured: pair.vi.featured || pair.en.featured,
      tags: pair.vi.tags,
      tagSlugs: pair.vi.tags.map((tag) => tagSlug(tag)),
      locales: {
        vi: pair.vi,
        en: pair.en,
      },
    });
  }

  posts.sort((a, b) => Number(b.featured) - Number(a.featured) || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return posts;
}

export function collectTags(posts) {
  const tags = new Map();
  for (const post of posts) {
    post.tags.forEach((tag, index) => {
      const slug = post.tagSlugs[index];
      const existing = tags.get(slug) || { slug, label: tag, posts: [] };
      existing.posts.push(post);
      tags.set(slug, existing);
    });
  }
  return [...tags.values()]
    .map((tag) => ({ ...tag, posts: tag.posts.sort((a, b) => b.date.localeCompare(a.date)) }))
    .sort((a, b) => b.posts.length - a.posts.length || a.label.localeCompare(b.label));
}

export function relatedPosts(post, posts, limit = 3) {
  return posts
    .filter((candidate) => candidate.slug !== post.slug)
    .map((candidate) => ({ candidate, score: candidate.tags.filter((tag) => post.tags.includes(tag)).length }))
    .sort((a, b) => b.score - a.score || b.candidate.date.localeCompare(a.candidate.date))
    .slice(0, limit)
    .map((item) => item.candidate);
}
