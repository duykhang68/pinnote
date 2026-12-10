/**
 * Template HTML, RSS, sitemap và search index cho AIBLOG.
 * Không dùng framework, không gọi font/script bên ngoài — mọi thứ là HTML tĩnh.
 */

import {
  AUTHOR,
  LOCALE_META,
  ROOT_BRAND,
  ROOT_BRAND_URL,
  SITE_NAME,
  SITE_TAGLINE_EN,
  SITE_TAGLINE_VI,
  SITE_URL,
  absoluteUrl,
  alternateLocalePath,
  escapeHtml,
  escapeXml,
  formatDate,
  formatDateShort,
  localePath,
  readingTimeLabel,
  ui,
} from './config.mjs';

function iconSearch() {
  return '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>';
}

function iconArrow() {
  return '<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg>';
}

function iconClock() {
  return '<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>';
}

function iconRss() {
  return '<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M4 11a9 9 0 0 1 9 9"></path><path d="M4 4a16 16 0 0 1 16 16"></path><circle cx="5" cy="19" r="1"></circle></svg>';
}

function iconGlobe() {
  return '<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a15 15 0 0 1 0 18"></path><path d="M12 3a15 15 0 0 0 0 18"></path></svg>';
}

function tagLinks(post, locale) {
  return post.tags
    .map((tag, index) => {
      const href = localePath(locale, `/tags/${post.tagSlugs[index]}/`);
      return `<a class="tag" href="${escapeHtml(href)}">${escapeHtml(tag)}</a>`;
    })
    .join('');
}

function postUrl(post, locale) {
  return localePath(locale, `/posts/${post.slug}/`);
}

function postMeta(post, locale) {
  const entry = post.locales[locale];
  return [
    `<time datetime="${escapeHtml(entry.date)}">${escapeHtml(formatDate(entry.date, locale))}</time>`,
    `<span class="meta-sep" aria-hidden="true">·</span>`,
    `<span class="meta-read">${escapeHtml(readingTimeLabel(entry.words, locale))}</span>`,
  ].join('');
}

function postCard(post, locale) {
  const entry = post.locales[locale];
  const href = postUrl(post, locale);
  return [
    `<article class="post-card">`,
    `<div class="post-card-meta">${postMeta(post, locale)}</div>`,
    `<h3 class="post-card-title"><a href="${escapeHtml(href)}">${escapeHtml(entry.title)}</a></h3>`,
    `<p class="post-card-desc">${escapeHtml(entry.description)}</p>`,
    `<div class="post-card-foot"><div class="tag-row">${tagLinks(post, locale)}</div>`,
    `<a class="read-link" href="${escapeHtml(href)}">${escapeHtml(ui(locale).read)} ${iconArrow()}</a></div>`,
    `</article>`,
  ].join('');
}

function postIndexItem(post, locale, index) {
  const entry = post.locales[locale];
  return `<li><a href="${escapeHtml(postUrl(post, locale))}"><span class="index-num">${String(index + 1).padStart(2, '0')}</span><span class="index-title">${escapeHtml(entry.title)}</span><span class="index-date">${escapeHtml(formatDateShort(entry.date, locale))}</span></a></li>`;
}

function header(locale, path, active) {
  const t = ui(locale);
  const otherPath = alternateLocalePath(locale, path);
  const other = locale === 'vi' ? 'en' : 'vi';
  const nav = [
    { key: 'posts', label: t.navPosts, href: localePath(locale, '/posts/') },
    { key: 'topics', label: t.navTopics, href: localePath(locale, '/tags/') },
    { key: 'about', label: t.navAbout, href: localePath(locale, '/about/') },
  ];
  return [
    `<a class="skip-link" href="#main">${escapeHtml(t.skip)}</a>`,
    `<header class="site-header">`,
    `<div class="header-inner">`,
    `<a class="brand" href="${escapeHtml(localePath(locale, '/'))}" aria-label="${escapeHtml(SITE_NAME)}">`,
    `<span class="brand-mark" aria-hidden="true">AI</span>`,
    `<span class="brand-text"><span class="brand-name">${escapeHtml(SITE_NAME)}</span><span class="brand-sub">${escapeHtml(t.brandSub)}</span></span>`,
    `</a>`,
    `<nav class="site-nav" aria-label="${locale === 'vi' ? 'Điều hướng chính' : 'Primary navigation'}">`,
    nav.map((item) => `<a href="${escapeHtml(item.href)}"${active === item.key ? ' class="is-active" aria-current="page"' : ''}>${escapeHtml(item.label)}</a>`).join(''),
    `</nav>`,
    `<div class="header-tools">`,
    `<a class="icon-link" href="${escapeHtml(localePath(locale, '/search/'))}" aria-label="${escapeHtml(t.navSearch)}"${active === 'search' ? ' aria-current="page"' : ''}>${iconSearch()}</a>`,
    `<a class="lang-switch" href="${escapeHtml(otherPath)}" hreflang="${other}" lang="${other}" aria-label="${escapeHtml(t.langSwitch)}"><span aria-hidden="true">${escapeHtml(LOCALE_META[other].shortLabel)}</span><span class="lang-switch-full">${escapeHtml(t.langSwitchShort)}</span></a>`,
    `</div>`,
    `</div>`,
    `</header>`,
  ].join('');
}

function footer(locale) {
  const t = ui(locale);
  return [
    `<footer class="site-footer">`,
    `<div class="footer-inner">`,
    `<div class="footer-brand"><span class="brand-mark" aria-hidden="true">AI</span><div><strong>${escapeHtml(SITE_NAME)}</strong><p>${escapeHtml(t.footerNote)}</p></div></div>`,
    `<nav class="footer-nav" aria-label="${escapeHtml(t.footerNav)}"><a href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.posts)}</a><a href="${escapeHtml(localePath(locale, '/tags/'))}">${escapeHtml(t.topics)}</a><a href="${escapeHtml(localePath(locale, '/about/'))}">${escapeHtml(t.navAbout)}</a><a href="${escapeHtml(localePath(locale, '/search/'))}">${escapeHtml(t.navSearch)}</a></nav>`,
    `<div class="footer-meta"><a href="${escapeHtml(localePath(locale, '/rss.xml'))}">${iconRss()} ${escapeHtml(t.rss)}</a><a href="/sitemap.xml">${escapeHtml(t.sitemap)}</a><span>${escapeHtml(ROOT_BRAND)}</span></div>`,
    `</div>`,
    `<div class="footer-bottom"><span>© ${new Date().getUTCFullYear()} ${escapeHtml(SITE_NAME)}</span><span>${escapeHtml(t.footerRights)}</span><span>Cloudflare Workers · 0px</span></div>`,
    `</footer>`,
  ].join('');
}

function jsonLdScript(data) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

export function layout({
  locale,
  title,
  description,
  path,
  type = 'website',
  active = '',
  content,
  noindex = false,
  jsonLd = null,
  ogImage = null,
}) {
  const meta = LOCALE_META[locale];
  const t = ui(locale);
  const canonical = absoluteUrl(path);
  const altPath = alternateLocalePath(locale, path);
  const other = locale === 'vi' ? 'en' : 'vi';
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`;
  const ogPath = ogImage || `/assets/og-default-${locale}.svg`;
  const image = absoluteUrl(ogPath);
  return [
    `<!doctype html>`,
    `<html lang="${meta.htmlLang}" dir="${meta.dir}">`,
    `<head>`,
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`,
    `<title>${escapeHtml(fullTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta name="author" content="${escapeHtml(AUTHOR)}">`,
    `<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">`,
    `<meta name="theme-color" content="#fbfaf7">`,
    `<meta name="color-scheme" content="light">`,
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<link rel="alternate" hreflang="vi" href="${escapeHtml(absoluteUrl(locale === 'vi' ? path : alternateLocalePath(locale, path)))}">`,
    `<link rel="alternate" hreflang="en" href="${escapeHtml(absoluteUrl(locale === 'en' ? path : alternateLocalePath(locale, path)))}">`,
    `<link rel="alternate" hreflang="x-default" href="${escapeHtml(absoluteUrl(locale === 'vi' ? path : alternateLocalePath(locale, path)))}">`,
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(t.rssTitle)}" href="${escapeHtml(absoluteUrl(localePath(locale, '/rss.xml')))}">`,
    `<link rel="icon" href="/assets/favicon.ico" sizes="48x48">`,
    `<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">`,
    `<link rel="stylesheet" href="/assets/styles.css">`,
    `<script src="/assets/app.js" defer></script>`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:locale" content="${meta.ogLocale}">`,
    `<meta property="og:locale:alternate" content="${LOCALE_META[other].ogLocale}">`,
    `<meta property="og:image" content="${escapeHtml(image)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${escapeHtml(`${SITE_NAME} — ${title}`)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(image)}">`,
    `<meta name="generator" content="AIBLOG static generator">`,
    jsonLd ? jsonLdScript(jsonLd) : '',
    `</head>`,
    `<body data-locale="${locale}" data-page="${escapeHtml(active)}">`,
    header(locale, path, active),
    `<main id="main" tabindex="-1">${content}</main>`,
    footer(locale),
    `</body>`,
    `</html>`,
  ].filter(Boolean).join('\n');
}

function blogJsonLd(locale, path) {
  const t = ui(locale);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        name: SITE_NAME,
        url: absoluteUrl(localePath(locale, '/')),
        inLanguage: locale,
        description: t.siteDescription,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${absoluteUrl(localePath(locale, '/search/'))}?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'Blog',
        name: `${SITE_NAME} — AI & Tech Journal`,
        url: absoluteUrl(localePath(locale, '/')),
        description: t.siteDescription,
        inLanguage: locale,
        publisher: {
          '@type': 'Organization',
          name: ROOT_BRAND,
          url: ROOT_BRAND_URL,
        },
      },
    ],
  };
}

export function homePage(posts, tags, locale) {
  const t = ui(locale);
  const featured = posts.find((post) => post.featured) || posts[0] || null;
  const latest = featured ? posts.filter((post) => post.slug !== featured.slug) : posts;
  const issueDate = posts.reduce((newest, post) => (post.date > newest ? post.date : newest), posts[0]?.date || new Date().toISOString().slice(0, 10));
  const featuredBlock = featured
    ? (() => {
        const entry = featured.locales[locale];
        return [
          `<article class="featured-card">`,
          `<div class="featured-label">${escapeHtml(t.featured)}</div>`,
          `<div class="featured-meta">${postMeta(featured, locale)}</div>`,
          `<h2 class="featured-title"><a href="${escapeHtml(postUrl(featured, locale))}">${escapeHtml(entry.title)}</a></h2>`,
          `<p class="featured-desc">${escapeHtml(entry.description)}</p>`,
          `<div class="featured-foot"><div class="tag-row">${tagLinks(featured, locale)}</div><a class="button button-dark" href="${escapeHtml(postUrl(featured, locale))}">${escapeHtml(t.read)} ${iconArrow()}</a></div>`,
          `</article>`,
        ].join('');
      })()
    : `<p class="empty-note">${escapeHtml(t.noResults)}</p>`;

  const content = [
    `<section class="masthead">`,
    `<div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.brandSub)}</div>`,
    `<div class="masthead-grid">`,
    `<h1>${escapeHtml(locale === 'vi' ? 'Ghi chép kỹ thuật AI, viết cho người phải ship sản phẩm.' : 'AI engineering notes for people who ship.')}</h1>`,
    `<div class="masthead-aside"><p class="issue-line">${escapeHtml(t.issue)} · ${escapeHtml(formatDate(issueDate, locale))} · ${escapeHtml(LOCALE_META[locale].shortLabel)}</p><p class="lede">${escapeHtml(locale === 'vi' ? SITE_TAGLINE_VI : SITE_TAGLINE_EN)}</p><div class="masthead-actions"><a class="button button-dark" href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.allPosts)} ${iconArrow()}</a><a class="text-link" href="${escapeHtml(localePath(locale, '/rss.xml'))}">${iconRss()} ${escapeHtml(t.rss)}</a></div></div>`,
    `</div>`,
    `</section>`,
    `<div class="layout">`,
    `<div class="main-column">`,
    featuredBlock,
    `<section class="section" aria-labelledby="latest-heading">`,
    `<div class="section-head"><h2 id="latest-heading">${escapeHtml(t.latest)}</h2><span class="section-count">${escapeHtml(String(latest.length).padStart(2, '0'))}</span></div>`,
    latest.length ? `<div class="post-list">${latest.map((post) => postCard(post, locale)).join('')}</div>` : `<p class="empty-note">${escapeHtml(t.noResults)}</p>`,
    `</section>`,
    `</div>`,
    `<aside class="sidebar" aria-label="${escapeHtml(t.index)}">`,
    `<section class="side-block"><div class="side-head"><h2>${escapeHtml(t.index)}</h2><span>${escapeHtml(String(posts.length).padStart(2, '0'))}</span></div><ol class="index-list">${posts.map((post, index) => postIndexItem(post, locale, index)).join('')}</ol></section>`,
    `<section class="side-block"><div class="side-head"><h2>${escapeHtml(t.topics)}</h2><span>${escapeHtml(String(tags.length).padStart(2, '0'))}</span></div><div class="tag-cloud">${tags.map((tag) => `<a class="tag tag-large" href="${escapeHtml(localePath(locale, `/tags/${tag.slug}/`))}">${escapeHtml(tag.label)}<span class="tag-count">${tag.posts.length}</span></a>`).join('')}</div></section>`,
    `<section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.editorNote)}</h2></div><p>${escapeHtml(t.editorNoteBody)}</p><ol class="principle-list"><li>${escapeHtml(t.principle1)}</li><li>${escapeHtml(t.principle2)}</li><li>${escapeHtml(t.principle3)}</li></ol></section>`,
    `</aside>`,
    `</div>`,
  ].join('\n');

  return layout({
    locale,
    title: `${SITE_NAME} — ${locale === 'vi' ? 'Kỹ thuật AI & Cloudflare' : 'AI & Cloudflare Engineering'}`,
    description: t.homeMetaDescription,
    path: localePath(locale, '/'),
    active: 'home',
    content,
    jsonLd: blogJsonLd(locale, localePath(locale, '/')),
  });
}

function extractHeadings(html) {
  const headings = [];
  const regex = /<h([23])\s+id="([^"]+)"[^>]*>(.*?)<\/h\1>/g;
  for (let match = regex.exec(html); match; match = regex.exec(html)) {
    const text = match[3]
      .replace(/<a class="heading-anchor"[\s\S]*?<\/a>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&[a-z#0-9]+;/g, ' ')
      .trim();
    headings.push({ level: Number(match[1]), id: match[2], text });
  }
  return headings;
}

export function postPage(post, posts, locale) {
  const t = ui(locale);
  const entry = post.locales[locale];
  const path = postUrl(post, locale);
  const headings = extractHeadings(entry.html);
  const related = posts
    .filter((candidate) => candidate.slug !== post.slug)
    .map((candidate) => ({ candidate, score: candidate.tags.filter((tag) => post.tags.includes(tag)).length }))
    .sort((a, b) => b.score - a.score || b.candidate.date.localeCompare(a.candidate.date))
    .slice(0, 3)
    .map((item) => item.candidate);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: entry.title,
        description: entry.description,
        datePublished: entry.date,
        dateModified: entry.updated || entry.date,
        author: { '@type': 'Person', name: entry.author || AUTHOR },
        publisher: {
          '@type': 'Organization',
          name: ROOT_BRAND,
          url: ROOT_BRAND_URL,
        },
        mainEntityOfPage: { '@type': 'WebPage', '@id': absoluteUrl(path) },
        articleSection: post.tags[0] || '',
        keywords: post.tags.join(', '),
        inLanguage: locale,
        wordCount: entry.words,
        url: absoluteUrl(path),
        image: absoluteUrl(`/assets/og/${post.slug}-${locale}.svg`),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.home, item: absoluteUrl(localePath(locale, '/')) },
          { '@type': 'ListItem', position: 2, name: t.posts, item: absoluteUrl(localePath(locale, '/posts/')) },
          { '@type': 'ListItem', position: 3, name: entry.title, item: absoluteUrl(path) },
        ],
      },
    ],
  };

  const content = [
    `<div class="article-layout">`,
    `<article class="article">`,
    `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="${escapeHtml(localePath(locale, '/'))}">${escapeHtml(t.home)}</a><span aria-hidden="true">/</span><a href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.posts)}</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(entry.title)}</span></nav>`,
    `<header class="article-header">`,
    `<div class="kicker">${escapeHtml(post.tags[0] || t.posts)}</div>`,
    `<h1>${escapeHtml(entry.title)}</h1>`,
    `<p class="article-lede">${escapeHtml(entry.description)}</p>`,
    `<div class="article-meta">${postMeta(post, locale)}<span class="meta-sep" aria-hidden="true">·</span><span>${escapeHtml(t.by)} ${escapeHtml(entry.author || AUTHOR)}</span><a class="inline-lang" href="${escapeHtml(alternateLocalePath(locale, path))}" hreflang="${locale === 'vi' ? 'en' : 'vi'}">${escapeHtml(t.langSwitch)} ${iconGlobe()}</a></div>`,
    `</header>`,
    `<div class="article-body">${entry.html}</div>`,
    `<footer class="article-footer">`,
    `<div class="tag-row">${tagLinks(post, locale)}</div>`,
    `<div class="article-actions"><a class="button button-dark" href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.backPosts)} ${iconArrow()}</a><a class="text-link" href="${escapeHtml(localePath(locale, '/search/'))}">${iconSearch()} ${escapeHtml(t.navSearch)}</a></div>`,
    `</footer>`,
    `</article>`,
    `<aside class="article-sidebar">`,
    headings.length ? `<nav class="side-block toc" aria-label="${escapeHtml(t.toc)}"><div class="side-head"><h2>${escapeHtml(t.toc)}</h2></div><ol>${headings.map((heading) => `<li class="toc-level-${heading.level}"><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`).join('')}</ol></nav>` : '',
    `<section class="side-block"><div class="side-head"><h2>${escapeHtml(t.related)}</h2></div><ul class="related-list">${related.map((item) => `<li><a href="${escapeHtml(postUrl(item, locale))}"><span>${escapeHtml(item.locales[locale].title)}</span><small>${escapeHtml(formatDateShort(item.date, locale))}</small></a></li>`).join('')}</ul></section>`,
    `<section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.rss)}</h2></div><p>${escapeHtml(locale === 'vi' ? 'Theo dõi bài mới qua RSS, không cần tài khoản.' : 'Follow new posts over RSS. No account needed.')}</p><a class="text-link" href="${escapeHtml(localePath(locale, '/rss.xml'))}">${iconRss()} RSS</a></section>`,
    `</aside>`,
    `</div>`,
  ].join('\n');

  return layout({
    locale,
    title: entry.title,
    description: entry.description,
    path,
    type: 'article',
    active: 'posts',
    content,
    jsonLd,
    ogImage: `/assets/og/${post.slug}-${locale}.svg`,
  });
}

export function postsPage(posts, locale) {
  const t = ui(locale);
  const content = [
    `<section class="masthead masthead-compact"><div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.posts)}</div><div class="masthead-grid"><h1>${escapeHtml(t.allPosts)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(locale === 'vi' ? 'Toàn bộ bài đã xuất bản, mới nhất trước. Lọc theo chủ đề hoặc tìm kiếm toàn văn.' : 'Every published article, newest first. Filter by topic or search the full text.')}</p><p class="issue-line">${posts.length} ${escapeHtml(locale === 'vi' ? 'bài' : 'posts')}</p></div></div></section>`,
    `<div class="layout"><div class="main-column"><div class="post-list post-list-full">${posts.map((post) => postCard(post, locale)).join('') || `<p class="empty-note">${escapeHtml(t.noResults)}</p>`}</div></div><aside class="sidebar" aria-label="${escapeHtml(t.index)}"><section class="side-block"><div class="side-head"><h2>${escapeHtml(t.index)}</h2><span>${String(posts.length).padStart(2, '0')}</span></div><ol class="index-list">${posts.map((post, index) => postIndexItem(post, locale, index)).join('')}</ol></section><section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.editorNote)}</h2></div><p>${escapeHtml(t.editorNoteBody)}</p></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: t.allPosts,
    description: t.homeMetaDescription,
    path: localePath(locale, '/posts/'),
    active: 'posts',
    content,
    jsonLd: blogJsonLd(locale, localePath(locale, '/posts/')),
  });
}

export function tagsPage(tags, posts, locale) {
  const t = ui(locale);
  const content = [
    `<section class="masthead masthead-compact"><div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.topics)}</div><div class="masthead-grid"><h1>${escapeHtml(t.allTopics)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(locale === 'vi' ? 'Các cụm chủ đề đang được viết. Mỗi thẻ là một URL ổn định, có sitemap riêng.' : 'Active topic clusters. Every tag is a stable URL with its own place in the sitemap.')}</p><p class="issue-line">${tags.length} ${escapeHtml(locale === 'vi' ? 'chủ đề' : 'topics')} · ${posts.length} ${escapeHtml(locale === 'vi' ? 'bài' : 'posts')}</p></div></div></section>`,
    `<div class="layout"><div class="main-column"><div class="tag-grid">${tags.map((tag) => `<a class="tag-card" href="${escapeHtml(localePath(locale, `/tags/${tag.slug}/`))}"><span class="tag-card-label">${escapeHtml(tag.label)}</span><span class="tag-card-count">${tag.posts.length} ${escapeHtml(locale === 'vi' ? 'bài' : 'posts')}</span><span class="tag-card-arrow" aria-hidden="true">${iconArrow()}</span></a>`).join('')}</div></div><aside class="sidebar"><section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.editorNote)}</h2></div><p>${escapeHtml(t.editorNoteBody)}</p></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: t.allTopics,
    description: t.tagsMetaDescription,
    path: localePath(locale, '/tags/'),
    active: 'topics',
    content,
    jsonLd: blogJsonLd(locale, localePath(locale, '/tags/')),
  });
}

export function tagPage(tag, locale) {
  const t = ui(locale);
  const path = localePath(locale, `/tags/${tag.slug}/`);
  const content = [
    `<section class="masthead masthead-compact"><div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.topics)}</div><div class="masthead-grid"><h1>${escapeHtml(tag.label)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(locale === 'vi' ? `Tất cả bài được gắn thẻ ${tag.label}.` : `Every article tagged ${tag.label}.`)}</p><p class="issue-line">${tag.posts.length} ${escapeHtml(locale === 'vi' ? 'bài' : 'posts')}</p><div class="masthead-actions"><a class="text-link" href="${escapeHtml(localePath(locale, '/tags/'))}">← ${escapeHtml(t.allTopics)}</a></div></div></div></section>`,
    `<div class="layout"><div class="main-column"><div class="post-list post-list-full">${tag.posts.map((post) => postCard(post, locale)).join('')}</div></div><aside class="sidebar"><section class="side-block"><div class="side-head"><h2>${escapeHtml(t.index)}</h2><span>${String(tag.posts.length).padStart(2, '0')}</span></div><ol class="index-list">${tag.posts.map((post, index) => postIndexItem(post, locale, index)).join('')}</ol></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: `${t.topics}: ${tag.label}`,
    description: locale === 'vi' ? `Các bài AIBLOG về ${tag.label}.` : `AIBLOG articles about ${tag.label}.`,
    path,
    active: 'topics',
    content,
  });
}

export function aboutPage(locale) {
  const t = ui(locale);
  const content = [
    `<section class="masthead"><div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.aboutTitle)}</div><div class="masthead-grid"><h1>${escapeHtml(t.aboutTitle)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(t.aboutLead)}</p><p class="issue-line">${escapeHtml(ROOT_BRAND)} · Cloudflare Workers</p></div></div></section>`,
    `<div class="layout"><div class="main-column about-prose"><p>${escapeHtml(t.aboutP1)}</p><p>${escapeHtml(t.aboutP2)}</p><p>${escapeHtml(t.aboutP3)}</p><h2>${escapeHtml(t.aboutPrinciples)}</h2><div class="principle-grid"><section><span class="principle-num">01</span><h3>${escapeHtml(t.aboutPrinciple1Title)}</h3><p>${escapeHtml(t.aboutPrinciple1Body)}</p></section><section><span class="principle-num">02</span><h3>${escapeHtml(t.aboutPrinciple2Title)}</h3><p>${escapeHtml(t.aboutPrinciple2Body)}</p></section><section><span class="principle-num">03</span><h3>${escapeHtml(t.aboutPrinciple3Title)}</h3><p>${escapeHtml(t.aboutPrinciple3Body)}</p></section></div><h2>${escapeHtml(t.aboutContact)}</h2><p>${escapeHtml(t.aboutContactBody)}</p></div><aside class="sidebar"><section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.rss)}</h2></div><p>${escapeHtml(locale === 'vi' ? 'Theo dõi bài mới qua RSS.' : 'Follow new posts over RSS.')}</p><a class="text-link" href="${escapeHtml(localePath(locale, '/rss.xml'))}">${iconRss()} RSS</a></section><section class="side-block"><div class="side-head"><h2>${escapeHtml(t.footerMeta)}</h2></div><ul class="meta-list"><li><a href="/sitemap.xml">${escapeHtml(t.sitemap)}</a></li><li><a href="${escapeHtml(localePath(locale, '/search/'))}">${escapeHtml(t.navSearch)}</a></li><li><a href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.posts)}</a></li></ul></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: t.aboutTitle,
    description: t.aboutMetaDescription,
    path: localePath(locale, '/about/'),
    active: 'about',
    content,
    jsonLd: blogJsonLd(locale, localePath(locale, '/about/')),
  });
}

export function searchPage(locale) {
  const t = ui(locale);
  const content = [
    `<section class="masthead masthead-compact"><div class="kicker">${escapeHtml(SITE_NAME)} · ${escapeHtml(t.searchTitle)}</div><div class="masthead-grid"><h1>${escapeHtml(t.searchTitle)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(t.searchLead)}</p></div></div></section>`,
    `<div class="layout"><div class="main-column">`,
    `<form class="search-form" role="search" action="${escapeHtml(localePath(locale, '/search/'))}" method="get">`,
    `<label class="visually-hidden" for="q">${escapeHtml(t.searchTitle)}</label>`,
    `<div class="search-box">${iconSearch()}<input id="q" name="q" type="search" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(t.searchPlaceholder)}"><button class="button button-dark" type="submit">${escapeHtml(t.searchButton)}</button></div>`,
    `<p class="search-hint">${escapeHtml(t.searchHint)}</p>`,
    `</form>`,
    `<div class="search-status" data-search-status aria-live="polite"></div>`,
    `<div class="search-results" data-search-results data-locale="${locale}" data-index="/assets/search-${locale}.json" data-loading="${escapeHtml(t.searchLoading)}" data-empty="${escapeHtml(t.searchEmpty)}" data-error="${escapeHtml(t.searchError)}" data-results="${escapeHtml(t.searchResults(0))}" data-clear="${escapeHtml(t.searchClear)}"></div>`,
    `<noscript><p class="empty-note">${escapeHtml(locale === 'vi' ? 'Bật JavaScript để tìm kiếm. Bạn vẫn có thể đọc toàn bộ bài trong mục Bài viết.' : 'Enable JavaScript to search. You can still browse every article under Posts.')}</p></noscript>`,
    `</div><aside class="sidebar"><section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.index)}</h2></div><p>${escapeHtml(locale === 'vi' ? 'Chỉ mục tĩnh được tải một lần, sau đó tìm kiếm chạy hoàn toàn trong trình duyệt.' : 'The static index is loaded once; search then runs entirely in your browser.')}</p><a class="text-link" href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.allPosts)} ${iconArrow()}</a></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: t.searchTitle,
    description: t.searchMetaDescription,
    path: localePath(locale, '/search/'),
    active: 'search',
    content,
    noindex: true,
  });
}

export function notFoundPage(locale) {
  const t = ui(locale);
  const content = [
    `<section class="masthead masthead-compact"><div class="kicker">${escapeHtml(SITE_NAME)} · 404</div><div class="masthead-grid"><h1>${escapeHtml(t.notFoundTitle)}</h1><div class="masthead-aside"><p class="lede">${escapeHtml(t.notFoundLead)}</p><div class="masthead-actions"><a class="button button-dark" href="${escapeHtml(localePath(locale, '/'))}">${escapeHtml(t.backHome)} ${iconArrow()}</a><a class="text-link" href="${escapeHtml(localePath(locale, '/search/'))}">${iconSearch()} ${escapeHtml(t.notFoundSearch)}</a></div></div></div></section>`,
    `<div class="layout"><div class="main-column"><p class="empty-note">${escapeHtml(locale === 'vi' ? 'Kiểm tra lại URL hoặc dùng tìm kiếm để tìm bài bạn cần.' : 'Check the URL or use search to find the article you need.')}</p></div><aside class="sidebar"><section class="side-block side-note"><div class="side-head"><h2>${escapeHtml(t.posts)}</h2></div><a class="text-link" href="${escapeHtml(localePath(locale, '/posts/'))}">${escapeHtml(t.allPosts)} ${iconArrow()}</a></section></aside></div>`,
  ].join('\n');
  return layout({
    locale,
    title: t.notFoundTitle,
    description: t.notFoundLead,
    path: locale === 'vi' ? '/404.html' : '/en/404.html',
    active: '',
    content,
    noindex: true,
  });
}

export function rssFeed(posts, locale) {
  const t = ui(locale);
  const newest = posts[0]?.date || new Date().toISOString().slice(0, 10);
  const items = posts
    .map((post) => {
      const entry = post.locales[locale];
      const link = absoluteUrl(postUrl(post, locale));
      const content = entry.html.replace(/]]>/g, ']]]]><![CDATA[>');
      return [
        `<item>`,
        `<title>${escapeXml(entry.title)}</title>`,
        `<link>${escapeXml(link)}</link>`,
        `<guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `<pubDate>${new Date(`${entry.date}T00:00:00Z`).toUTCString()}</pubDate>`,
        `<description>${escapeXml(entry.description)}</description>`,
        entry.tags.map((tag) => `<category>${escapeXml(tag)}</category>`).join(''),
        `<content:encoded><![CDATA[${content}]]></content:encoded>`,
        `</item>`,
      ].join('');
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">\n<channel>\n<title>${escapeXml(`${SITE_NAME} — ${locale === 'vi' ? 'Kỹ thuật AI & Cloudflare' : 'AI & Cloudflare Engineering'}`)}</title>\n<link>${escapeXml(absoluteUrl(localePath(locale, '/')))}</link>\n<description>${escapeXml(t.siteDescription)}</description>\n<language>${LOCALE_META[locale].rssLanguage}</language>\n<lastBuildDate>${new Date(`${newest}T00:00:00Z`).toUTCString()}</lastBuildDate>\n<atom:link href="${escapeXml(absoluteUrl(localePath(locale, '/rss.xml')))}" rel="self" type="application/rss+xml"/>\n${items}\n</channel>\n</rss>\n`;
}

export function sitemapXml(entries) {
  const urls = entries
    .map((entry) => {
      const alternates = (entry.alternates || [])
        .map((alt) => `<xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(absoluteUrl(alt.path))}"/>`)
        .join('');
      return `<url><loc>${escapeXml(absoluteUrl(entry.path))}</loc>${entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''}${entry.changefreq ? `<changefreq>${escapeXml(entry.changefreq)}</changefreq>` : ''}${entry.priority ? `<priority>${escapeXml(entry.priority)}</priority>` : ''}${alternates}</url>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export function robotsTxt() {
  return [
    `# AIBLOG — ${SITE_URL}`,
    '# Vietnamese-first AI & Cloudflare engineering journal.',
    'User-agent: *',
    'Allow: /',
    'Disallow: /404.html',
    'Disallow: /en/404.html',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    `Host: ${new URL(SITE_URL).host}`,
    '',
  ].join('\n');
}

export function searchIndex(posts, locale) {
  return JSON.stringify(
    posts.map((post) => {
      const entry = post.locales[locale];
      return {
        slug: post.slug,
        title: entry.title,
        description: entry.description,
        tags: entry.tags,
        tagSlugs: post.tagSlugs,
        date: entry.date,
        dateLabel: formatDate(entry.date, locale),
        minutes: entry.minutes,
        reading: readingTimeLabel(entry.words, locale),
        url: postUrl(post, locale),
        body: entry.plainText.slice(0, 2600),
      };
    })
  );
}

function wrapTitle(title, maxChars = 34) {
  const words = String(title).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= maxChars) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
    if (lines.length === 4) break;
  }
  if (line && lines.length < 5) lines.push(line);
  return lines.slice(0, 5);
}

export function ogSvg(post, locale) {
  const entry = post.locales[locale];
  const lines = wrapTitle(entry.title, 34);
  const text = lines
    .map((line, index) => `<text x="64" y="${250 + index * 74}" class="title">${escapeXml(line)}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(entry.title)}">
<rect width="1200" height="630" fill="#fbfaf7"/>
<rect x="0" y="0" width="1200" height="14" fill="#137333"/>
<rect x="64" y="64" width="44" height="44" fill="#12120f"/>
<text x="86" y="94" fill="#fbfaf7" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">AI</text>
<text x="120" y="92" fill="#12120f" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700" letter-spacing="3">AIBLOG</text>
<text x="120" y="112" fill="#5b5b52" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="2">AI &amp; TECH JOURNAL</text>
<text x="64" y="190" fill="#137333" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" letter-spacing="3">${escapeXml(post.tags[0] || 'AI')} · ${escapeXml(formatDate(entry.date, locale))}</text>
<g fill="#12120f" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="58" font-weight="800" letter-spacing="-2">${text}</g>
<line x1="64" y1="548" x2="1136" y2="548" stroke="#d8d5cb" stroke-width="2"/>
<text x="64" y="590" fill="#5b5b52" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">${escapeXml(entry.description.slice(0, 110))}</text>
<text x="1136" y="590" fill="#137333" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700">0px / vi-en</text>
</svg>`;
}

export function defaultOgSvg(locale = 'vi') {
  const vi = locale === 'vi';
  const lines = vi
    ? ['Ghi chép kỹ thuật AI,', 'viết cho người ship.']
    : ['AI engineering notes', 'for people who ship.'];
  const label = vi ? 'AIBLOG — Tạp chí kỹ thuật AI' : 'AIBLOG — AI & Tech Journal';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(label)}">
<rect width="1200" height="630" fill="#fbfaf7"/>
<rect x="0" y="0" width="1200" height="14" fill="#137333"/>
<rect x="64" y="64" width="44" height="44" fill="#12120f"/>
<text x="86" y="94" fill="#fbfaf7" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="14" font-weight="700">AI</text>
<text x="120" y="92" fill="#12120f" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16" font-weight="700" letter-spacing="3">AIBLOG</text>
<text x="120" y="112" fill="#5b5b52" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" letter-spacing="2">AI &amp; TECH JOURNAL</text>
<text x="64" y="238" fill="#12120f" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="72" font-weight="800" letter-spacing="-3">${escapeXml(lines[0])}</text>
<text x="64" y="318" fill="#12120f" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="72" font-weight="800" letter-spacing="-3">${escapeXml(lines[1])}</text>
<text x="64" y="390" fill="#5b5b52" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif" font-size="26">Cloudflare Workers · RAG · Prompt engineering · Edge architecture</text>
<line x1="64" y1="520" x2="1136" y2="520" stroke="#d8d5cb" stroke-width="2"/>
<text x="64" y="562" fill="#137333" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="18" font-weight="700">${escapeXml(new URL(SITE_URL).host)}</text>
<text x="1136" y="562" fill="#5b5b52" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="16">VI / EN · 0px · no shadows</text>
</svg>`;
}

export { postUrl, tagLinks, extractHeadings };
