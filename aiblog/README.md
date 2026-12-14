# AIBLOG

Tạp chí kỹ thuật AI & Cloudflare của shday.vn. Site tĩnh sinh từ Markdown, chạy trên **Cloudflare Workers Assets** — không server thường trực, không database cho phần đọc, không API bên thứ ba khi tải trang.

An AI & Cloudflare engineering journal under shday.vn. Static Markdown site on **Cloudflare Workers Assets** — no always-on server, no read-path database, no third-party API on page load.

## Chạy local

```bash
npm run aiblog:build
cd aiblog && npx wrangler dev --var AIBLOG_DEV:1
```

Mở `http://localhost:8787`. Worker local phục vụ `dist/` qua binding `ASSETS`.
`AIBLOG_DEV=1` chỉ dùng khi chạy local: nó tắt ép HTTPS và host isolation vì
`wrangler dev` ánh xạ request về hostname của route.

## Viết bài

Mỗi bài là một cặp file trong `aiblog/content/posts/`:

```text
<slug>.vi.md   # bản gốc tiếng Việt
<slug>.en.md   # bản dịch English đầy đủ
```

Frontmatter bắt buộc:

```yaml
---
title: "..."
description: "..."
date: 2026-12-10
updated: 2026-12-11       # optional
tags: Cloudflare, AI, Edge
featured: true            # optional
author: AIBLOG Editorial
---
```

Build sẽ **thất bại** nếu thiếu một trong hai ngôn ngữ, nếu tag/ngày giữa VI và EN không khớp, hoặc nếu frontmatter thiếu trường bắt buộc. Đây là cổng song ngữ.

## Kiến trúc

```text
aiblog/
  content/posts/       Markdown VI + EN
  lib/                 Markdown renderer, highlighter, templates, config
  static/              styles.css, app.js, favicon
  build.mjs            sinh toàn bộ dist/
  worker.mjs           host isolation, redirect, security headers
  wrangler.jsonc       Workers Assets + custom domain
  dist/                output (gitignored)
```

- **SEO**: canonical theo route, `hreflang` VI/EN, `og:url`, `og:site_name`, JSON-LD `Blog` / `Article` / `BreadcrumbList`, RSS, sitemap có alternate.
- **UI**: 0px border-radius, `box-shadow: none`, không web font ngoài, không ảnh hero, kích thước cố định → CLS = 0.
- **Tìm kiếm**: index JSON tĩnh tải một lần, lọc trong trình duyệt; không gọi API ngoài.
- **Bảo mật**: CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`; host lạ trả `421`; preview `*.workers.dev` bị `noindex`.

## Deploy

```bash
cd aiblog
node build.mjs
wrangler deploy
```

[PRM-148] `wrangler.jsonc` **không** gắn custom domain nào và bật `workers_dev`: Worker này chỉ phục vụ preview tại `https://aiblog.tamsudev-com.workers.dev` (host preview tự gắn `noindex`). Domain `subdomain aiblog cũ (đã gỡ)` thuộc Worker Still Here (dữ liệu D1 `stillhere-db`) — tuyệt đối không thêm `routes` custom domain `subdomain aiblog cũ (đã gỡ)` vào file này, vì deploy sẽ chiếm lại domain và che mất nội dung gốc của Still Here. Canonical/OG/RSS/sitemap được sinh theo `SITE_URL` (mặc định preview `*.workers.dev`).

[PRM-148] `wrangler.jsonc` attaches **no** custom domain and enables `workers_dev`: this Worker only serves the preview at `https://aiblog.tamsudev-com.workers.dev` (preview hosts are automatically `noindex`). The `subdomain aiblog cũ (đã gỡ)` domain belongs to the Still Here Worker (D1 `stillhere-db`) — never add an `subdomain aiblog cũ (đã gỡ)` custom-domain route here, or deploying will reclaim the domain and shadow Still Here's original content. Canonical/OG/RSS/sitemap output follows `SITE_URL` (the `*.workers.dev` preview by default).

## Kiểm chứng

```bash
curl -I https://aiblog.tamsudev-com.workers.dev
curl -s https://aiblog.tamsudev-com.workers.dev/sitemap.xml | head
curl -s https://aiblog.tamsudev-com.workers.dev/robots.txt
curl -s https://aiblog.tamsudev-com.workers.dev/rss.xml | head
curl -s https://aiblog.tamsudev-com.workers.dev/posts/edge-llm-workers/ | grep canonical
```

Kiểm tra thêm (trên preview `*.workers.dev`, không kiểm trên `subdomain aiblog cũ (đã gỡ)` vì domain đó nay thuộc Still Here):

- `https://aiblog.tamsudev-com.workers.dev/en/` trả 200 và `lang="en"`.
- `https://aiblog.tamsudev-com.workers.dev/posts/khong-ton-tai/` trả 404, có `X-Robots-Tag: noindex`.
- `https://aiblog.tamsudev-com.workers.dev/assets/search-vi.json` trả JSON.
- Không có mixed content: mọi asset là same-origin, không font/CDN ngoài.
- `curl -sI https://aiblog.tamsudev-com.workers.dev | grep -i strict-transport` có HSTS.
