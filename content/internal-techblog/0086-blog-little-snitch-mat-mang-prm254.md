# Nhật kí lập trình #0086 — Đăng bài blog "Gỡ Little Snitch sai cách gây mất mạng" (VI+EN)

## Vấn đề

Admin giao task nội dung: viết một bài blog chia sẻ "bài học xương máu" hoàn toàn bằng tiếng Việt cho chuyên mục blog công khai `https://shday.app/blog/`, chủ đề trải nghiệm thật — gỡ Little Snitch bằng cách kéo `Little Snitch.app` vào Thùng rác khiến máy Mac mất Internet hoàn toàn trong khi Wi-Fi vẫn hiện đầy vạch. Bài phải có cấu trúc thực chiến: triệu chứng → giải phẫu nguyên nhân (Network Extension + LaunchDaemons) → quy trình cứu mạng 4 bước kèm khối lệnh `bash` copy-paste được → bài học → đoạn kết dẫn về `shday.app`.

Ràng buộc ẩn của repo mà task nào đụng `/blog` cũng phải tôn trọng: bài công khai bắt buộc có cặp `src/content/blog-<slug>.md` (VI) + `.en.md` (EN), seed entry trong `adminStore.ts`, dòng `<url>` trong `public/sitemap.xml`, và OG image 1200×630 sinh từ pipeline `generate_og_images.py`.

## Điều tra & Terminal Log

```
git show --stat 9e7e9a2   # commit mẫu "publish CVE vs CWE post"
  content/blog/*.vi-en.md | public/og/*.png | public/sitemap.xml
  scripts/og-routes.json | src/assets/og-manifest.ts
  src/content/blog-*.md | src/lib/adminStore.ts   → 7 file, đúng template cần follow

grep -n "bodyFileVi" src/lib/adminStore.ts
  bodyVi: '', bodyFileVi: 'blog-<slug>.md', bodyEn: '', bodyFileEn: 'blog-<slug>.en.md'
  → seed metadata-only; thân bài nạp lười qua src/lib/blogBodies.ts (import.meta.glob ?raw)

python3 scripts/generate_og_images.py
  discover_blog_posts(): CONTENT_DIR.glob("*.md") bỏ *.en.md, slug = stem[5:] (bỏ tiền tố "blog-")
  → generated public/og/go-little-snitch-sai-cach-mat-mat-wi-fi.png (52247 bytes)
  wrote src/assets/og-manifest.ts (39 entries), scripts/og-routes.json (39 routes)
  WCAG AAA verified: every text/background pair >= 7.0:1

node scripts/audit-locale.mjs src/lib/adminStore.ts src/content/blog-*.md
  → 3 file(s), 0 hard-coded JSX sentence(s)
npx tsc --noEmit                       → exit 0
npm run build:cloudflare               → OK, dist/_worker.js 125.6kb, OG stubs 38 route
node scripts/sync-architecture.mjs --check
  → [arch:check] OK — sitemap body matches sources (hash 5f92b8e966cf601f)
git push origin HEAD:main              → 5db82c9..b6b3027
gh run list                            → 49097140508 Deploy to Cloudflare Pages (in_progress)
```

## Giải pháp & Kiến trúc

1. **Nội dung hai file song ngữ** — `src/content/blog-go-little-snitch-sai-cach-mat-mat-wi-fi.md` (VI, ~100 dòng, 4 khối `bash`: `systemextensionsctl list`/`sfltool dumpbtm`, `ls` dò plist, `rm -f` daemon/agent + `resetbtm`, `ping -c 4`) và bản `.en.md` dịch đủ đối ứng — vượt cổng song ngữ trước commit.
2. **Seed entry `adminStore.ts`** — `id: blog-go-little-snitch-mat-mang`, `slug: go-little-snitch-sai-cach-mat-mat-wi-fi`, `titleVi/titleEn` + `excerptVi/excerptEn` đầy đủ cặp, `bodyVi/bodyEn: ''` + `bodyFileVi/BodyFileEn` để `blogBodies.ts` nạp lười theo `(slug, lang)` — không kéo thân bài vào main chunk (bài ~8KB×2).
3. **SEO index** — thêm `<url>` vào `public/sitemap.xml` (lastmod 2026-12-13, priority 0.8); OG pipeline tự sinh `public/og/<slug>.png` + cập nhật `og-manifest.ts` và `og-routes.json` (WCAG AAA tự kiểm tra).
4. **Không đụng route/architecture** — bài nằm dưới `/blog` động sẵn có nên `sync-architecture --check` giữ nguyên hash cấu trúc, không cần `arch:sync`.

## Kiểm chứng & Bài học

- Cổng: `audit-locale` 0 vi phạm → `tsc --noEmit` xanh → `build:cloudflare` xanh → `arch:check` OK → push `b6b3027` → run `49097140508`.
- Bài học: pipeline đăng bài blog công khai của repo đã cố định ở 7 file theo commit mẫu `9e7e9a2` (CVE vs CWE) — bước dễ quên nhất là OG image: thiếu `python3 scripts/generate_og_images.py` thì link chia sẻ ra Facebook/Zalo sẽ dùng ảnh mặc định, và `og-routes.json`/`og-manifest.ts` phải được commit cùng lúc vì chúng do script sinh ra, không sửa tay.
- Quy tắc `bodyVi: ''` + `bodyFile*` phải giữ nguyên: ghi thân bài thẳng vào seed sẽ phá cơ chế lazy-load và đẩy ~16KB vào main chunk — đúng lỗi performance đã từng fix ở PRM-197.

<!-- production-links-footer -->
