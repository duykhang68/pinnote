# New 1200×630 OG Images for PinNote: A Dedicated Cover for Every Link

When you paste a PinNote link into Facebook, Zalo, or Telegram, the preview image decides within a second whether anyone clicks. Until now, every link on `shday.app` showed the same square `pwa-512x512.png` icon — and the generated blog covers used garish three-stop neon gradients that swallowed the white text on top. This post walks through the full Open Graph image upgrade: the familiar three-tier editorial skeleton stays exactly where it was, but the color system, typography, and publishing pipeline were rebuilt so **every public link gets its own sharp 1200×630 cover** — readable even by crawlers that never run JavaScript.

## The problem: one square icon for every link

The homepage declared `og:image` pointing at `pwa-512x512.png` — a 512px square, not the wide 1200×630 ratio Facebook and X prefer. Sub-pages such as `/pricing` or `/pet-club` had no static `og:image` at all: the tag was attached by client-side JavaScript through `seoEngine`, and Facebook's crawler **does not run JavaScript**. The crawler therefore guessed, fell back to a default icon, or picked up the wrong blog image for the homepage.

Even the blog covers that did exist were hard to read: a coral → magenta → violet gradient has a very bright middle stop, where white text only reaches about 3:1 contrast — washed out in daylight and amateur-looking against Facebook's white background.

## Investigation: meta tags that only exist after JavaScript runs

Tracing the pipeline showed an architecture problem, not a single wrong tag:

- Root `index.html` used the square icon for `og:image` and `twitter:image`.
- `seoEngine.ts` attached `og:image` dynamically per route, but only a few routes had an image; the homepage even pointed at `blog.png`.
- Cloudflare Pages served the same `dist/index.html` for every route via the SPA fallback `/* /index.html 200`, so the crawler received homepage meta even when opening `/pricing`.

For a crawler to read the right image, each public route needs its own static HTML file in the build — still plain static files on the Cloudflare edge, with no Worker involvement.

## The solution: keep the three-tier frame, rebuild color and delivery

The old OG layout was already good — workspace mock on top, brand band in the middle, editorial card at the bottom — so we kept the `1200×630` frame and upgraded each layer:

- **Curated deep-tone two-stop overlays**, grouped by page type: Cobalt Ink for the homepage, Emerald Trust for `/pricing` and `/checkout`, Indigo Slate for the blog (with a 4px accent bar rotating through four colors per post), Graphite Warm for guides and brand pages, and Midnight Plum for `/word-break` and `/pet-club`.
- **WCAG AAA contrast enforced inside the generator**: a `contrast_ratio()` helper following the WCAG 2.1 relative-luminance formula checks text against the lightest point of its band; below `7.0:1` the generator darkens or lightens step by step by 5% until it passes. The `--check` mode prints the measured ratio for every image.
- **Vietnamese fonts bundled locally**: Be Vietnam Pro (Bold/SemiBold/Medium) and JetBrains Mono (Medium) live in `scripts/fonts/` and are loaded directly when rendering — diacritics like `ư`, `ơ`, `ệ`, `ữ` no longer break the way they did with system DejaVu or Arial, and CI can render anywhere.
- **A more refined flat mockup**: a 24px technical grid, the 780px dual-screen window with a 2px outline and a `shday.app` title bar, the pixel hearts and floating gold pluses removed, and a per-page context badge added.
- **A cover for the homepage and every sub-link**: the generator now renders all public sitemap routes (33 URLs) plus `/checkout` and `/word-break`, together with every blog post — new art under `public/og/<route>.png`, versioned with `?v=2`.

## Publishing correctly for crawlers: static HTML per route

The most important change sits in the build step. `build-cloudflare-pages.mjs` now emits a dedicated `index.html` for each route (`dist/pricing/index.html`, `dist/blog/<slug>/index.html`, …) by cloning the homepage shell and swapping in the exact `og:title`, `og:description`, `og:url`, absolute `og:image`, `1200×630` dimensions, and matching Twitter tags — sourced from `scripts/og-routes.json`, which the generator emits as the single source for both artwork and meta. Cloudflare Pages serves these static files ahead of the SPA fallback, so the Facebook Sharing Debugger reads route-correct meta immediately, while the app stays a 100% static SPA and only `/api/*` ever touches the Worker.

The runtime was aligned too: `seoEngine` no longer points the homepage at the blog image, every public route derives its OG image from the manifest with `?v=2`, and the final build check fails if any stub still references the old square icon.

## Verification: from contrast ratios to `curl`

Verification closes the loop in four layers:

1. `python3 scripts/generate_og_images.py --check` — every image is exactly `1200×630`, under `120KB`, and every text/background pair measures `≥ 7.0:1`.
2. `npx tsc --noEmit` and `npm run build` pass cleanly, alongside the single-language audit for touched files.
3. `grep og:image` over the HTML files in `dist/` — homepage, `/pricing`, `/blog`, and a sample post all carry absolute `https://shday.app/og/<name>.png?v=2` URLs, with no trace of `pwa-512x512.png`.
4. The Facebook Sharing Debugger confirms the crawler picks up the right image and title per link; one click on **Scrape Again** clears the stale cache so the new art appears instantly.

## Takeaways

Three lessons worth keeping: first, crawler meta must be static HTML — tags attached by JavaScript serve browsers, not sharing bots. Second, contrast should be an automated pipeline check, not a promise in a document; the measurement itself caught several "report-beautiful" color pairs sitting at only 5–6.7:1. And third, keeping a proven layout and upgrading only its color, typography, and delivery layers produces a large visible improvement without breaking the product's familiar identity.

Try pasting a few links into Facebook or Zalo to see the new covers: the [homepage](https://shday.app/), [pricing](https://shday.app/pricing), the [blog](https://shday.app/blog), and [Pet Club](https://shday.app/pet-club).
