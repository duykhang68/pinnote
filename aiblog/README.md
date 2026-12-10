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

`wrangler.jsonc` gắn custom domain `aiblog.shday.app` và bật `workers_dev` để test. DNS record do Cloudflare Workers Custom Domain quản lý (proxied, tự cấp edge certificate).

### Đổi sang `aiblog.shday.vn`

Khi zone `shday.vn` đã được đăng ký và thêm vào Cloudflare:

1. Sửa `routes[0].pattern` trong `aiblog/wrangler.jsonc` thành `aiblog.shday.vn`.
2. Sửa `vars.SITE_URL` thành `https://aiblog.shday.vn`.
3. Build lại với biến môi trường:
   ```bash
   AIBLOG_SITE_URL=https://aiblog.shday.vn node build.mjs
   ```
4. `wrangler deploy`.
5. Bật zone settings: SSL/TLS **Full (strict)**, **Always Use HTTPS**, **Automatic HTTPS Rewrites**, **TLS 1.2+**.

Worker đã cho phép host `aiblog.shday.vn` trong `ALLOWED_HOSTS`; canonical/OG/RSS/sitemap sẽ dùng domain mới sau khi rebuild.

## Kiểm chứng

```bash
dig +short aiblog.shday.app
curl -I https://aiblog.shday.app
curl -I http://aiblog.shday.app          # phải 301 -> https
curl -s https://aiblog.shday.app/sitemap.xml | head
curl -s https://aiblog.shday.app/robots.txt
curl -s https://aiblog.shday.app/rss.xml | head
curl -s https://aiblog.shday.app/posts/edge-llm-workers/ | grep canonical
```

Kiểm tra thêm:

- `https://aiblog.shday.app/en/` trả 200 và `lang="en"`.
- `https://aiblog.shday.app/posts/khong-ton-tai/` trả 404, có `X-Robots-Tag: noindex`.
- `https://aiblog.shday.app/assets/search-vi.json` trả JSON.
- Không có mixed content: mọi asset là same-origin, không font/CDN ngoài.
- `curl -sI https://aiblog.shday.app | grep -i strict-transport` có HSTS.
