# Nhật kí lập trình #0071 — Ba hotfix một phiên: VI-first, root `/` → `/pinnote`, sổ thu chi gập 3 dòng

## Vấn đề

Admin giao ba task liên tiếp trên `~/Desktop/pinnote:main` với ràng buộc chung: giữ nguyên mọi thay đổi dở dang (không `reset`/`checkout --`/`clean`), CLS = 0, flat (`border-radius: 0`, không `box-shadow`), 390/780px. Trước khi rời Plan mode, admin yêu cầu tạo checkpoint riêng trong `changelog.md` — đã ghi mục `CHECKPOINT 2026-12-13` và thêm quy tắc thường trực vào `AGENTS.md`.

1. Chuyển toàn bộ UI sang tiếng Việt mà không đổi key/route/ID hay làm đứt luồng dữ liệu.
2. Root `/` luôn vào PinNote (`/pinnote`), các chức năng đi sub-routing; gỡ smart-jump tọa độ lệch, mở trang ở `y = 0`.
3. Sổ thu chi FinPocket mặc định gập, chỉ hiện 3 giao dịch gần nhất.

## Điều tra & Terminal Log

```
grep -rn "=> en;" src/components src/App.tsx
  MarkdownSlashEditor.tsx:157  PricingLivePreview.tsx:28  NotePrintModal.tsx:36
  ReceiptModal.tsx:12  BrandScreenPreviews.tsx:24  BrandIdentityView.tsx:148
  BlogView.tsx:122

npx wrangler d1 execute pinnotedb --remote --command "SELECT key,value FROM ui_settings WHERE key LIKE '%lang%'"
  public_default_lang = en ; admin_lang_mode = vi-force

node scripts/audit-locale.mjs <61 file TSX>  → 1 violation: WordBreakGame.tsx:337 (`0 && entry.word.length`)
sed -n '330,342p' WordBreakGame.tsx  → `shared > 0 && entry.word.length < bestEntry.word.length` = pure code, false positive; KHÔNG sửa logic game.

grep -n "border-radius|box-shadow" src/index.css → 68: border-radius: 0px !important ; 69: box-shadow: none !important (đã có sẵn)

cat public/_redirects → `/* /index.html 200`, chưa có rule root
grep -rn "behavior: 'smooth'" src → App.tsx coordinator (hash + mọi a[href^="#"]), smartJump.ts, NetLogV2View.tsx:1145
```

Phát hiện quan trọng: `getUiConfig()` trong `d1I18n.ts` trả `cache.config.defaultLang === 'vi' ? 'vi' : DEFAULT_CONFIG.defaultLang` — nên với config D1 đang là `en`, đổi `DEFAULT_CONFIG.defaultLang` sang `vi` **đủ để thắng**, không cần ghi production D1.

## Giải pháp & Kiến trúc

- **VI-first:** `d1I18n.ts` default `vi`; `App.tsx` `landingLocale` init `vi`; 7 helper `pick`/`t` ép `en` đổi sang `locale === 'vi' ? vi : en` (tất cả đã có prop `locale`, nên diff chỉ 1 dòng/file). Preference đã lưu & `?lang=` vẫn thắng (`App.tsx:788`).
- **Root:** `public/_redirects` thêm `/ /pinnote 301` trước SPA fallback; `parseLocationRoute('/')` trả `{tab:'notes', pathname:'/pinnote'}`; effect đồng bộ URL canonical hoá `replaceState('/pinnote')` khi pathname thô là `/` (dev/extension). Sub-routing giữ nguyên qua `/* /index.html 200`.
- **No Jump:** xoá coordinator smooth-jump của App, bỏ `smartJumpToElement` trong `handleReturnToNote` (chỉ focus editor), viết lại `smartJump.ts` dùng `scrollIntoView({block:'start', behavior:'auto'})` — bỏ measure offset, smooth, polling/drift; thêm effect `history.scrollRestoration = 'manual'` + `scrollTo(0,0)` theo `[currentPathname, routeSlug]`. BrandIdentityView bỏ auto-scroll (giữ highlight/flash), LabubuPetCuddle & NetLogV2View dùng scroll auto. Chạy `npm run arch:sync` để sitemap khớp route mới.
- **Ledger:** `FinPocketView` thêm `ledgerExpanded=false`; `visibleTransactions = ledgerExpanded ? filteredTransactions : filteredTransactions.slice(0,3)` (worker đã sort newest-first tại `worker/index.ts:878`); nút toggle `aria-expanded` `h-40px` song ngữ qua `t()`; loading/empty và số đếm vẫn dùng `filteredTransactions.length`.

## Kiểm chứng & Bài học

```
node scripts/audit-locale.mjs <14 file đã chạm>  → 0 hard-coded JSX sentence(s)
npx tsc --noEmit                                 → exit 0
npm run build                                    → ✓ built in 1.62s (chỉ warning chunk có sẵn)
npm run arch:sync                                → wrote architecture.md (204 lines, hash c1491870e5c54d06)
npm run coding:update -- --id=session-2026-12-13-3-hotfixes ... → đã ghi coding.md (44 file, +1021/−1772)
gsheets mutate batch ... → appended A78:H80 (PRM-244/245/246)
```

Bài học: (1) audit-locale không bắt helper `pick = (vi,en) => en` — phải grep riêng; (2) đọc kỹ `getUiConfig()` trước khi ghi D1 production, config `en` thực ra không override default mới; (3) audit có thể trả false positive trên biểu thức code thuần (`shared > 0 && …`) — phải mở file xác nhận trước khi sửa; (4) local đang sau `origin/main` với working tree bẩn → chưa commit/push trong phiên này để tránh làm mất thay đổi dở dang.

Database Cloudflare: `D1 pinnotedb · ui_settings` **không bị ghi** (chỉ đọc); `D1 pinnotedb · internal_techblog_posts` nhận bài này. Không R2/KV nào bị chạm.
