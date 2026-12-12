---
name: auto-fix-debug
description: |
  Controlled debugging for PinNote: reproduce with the exact command or log, find the root cause (reusing fixes already recorded in coding.md / changelog.md / internal techblog), fix within the task's safe scope, re-verify with tsc + audit + arch check + build, and stop to report when the fix is outside safe scope. Use when a build/typecheck/CI run fails, an API returns 4xx/5xx unexpectedly, or the user reports a bug. Triggers: "lỗi", "bug", "fix", "CI đỏ", "build fail", "500", "không chạy".
---

# auto-fix-debug — khoanh vùng lỗi và tự sửa có kiểm soát

## 1. Tái hiện bằng bằng chứng thật, không đoán

| Nguồn lỗi | Lệnh lấy log gốc |
|---|---|
| CI / deploy | `gh run list --limit 5` rồi `gh run view <id> --log-failed` |
| Typecheck | `npx tsc --noEmit 2>&1 \| head -50` |
| Build + bundle Worker | `npm run build:cloudflare 2>&1 \| tail -40` |
| Audit ngôn ngữ | `node scripts/audit-locale.mjs <files>` |
| Lệch sitemap | `node scripts/sync-architecture.mjs --check` |
| Route/API live | `npm run ii -- --target=<route> --env=prod` (chỉ GET/HEAD) |

Ghi lại lệnh và output quyết định (dùng cho techblog sau này). Chưa tái hiện được thì chưa sửa.

## 2. Tra kinh nghiệm cũ trước khi chế cách mới

```bash
git log --all --oneline --grep="<từ khóa triệu chứng>" | head
grep -rn "<từ khóa>" coding.md changelog.md content/internal-techblog/ | head
```

Các lỗi đã từng gặp trong repo này:

| Triệu chứng | Nguyên nhân / cách đã sửa |
|---|---|
| Run đỏ ở bước push changelog dù deploy đã xong | Race khi bot tự commit changelog (PRM-183): pull/rebase rồi retry trong workflow. |
| CI đỏ ở bước `audit-locale` | Chuỗi JSX cứng, tiếng Anh trong `vi`, hoặc VI/EN chồng nhau: chuyển qua `pick`/`t`. |
| CI đỏ ở `sync-architecture --check` | Thêm route/bảng mà quên chạy `npm run arch:sync`. |
| Người dùng gặp "Failed to fetch dynamically imported module" sau deploy | Chunk cũ trong cache (commit `ef716f4` + `ChunkErrorBoundary`); `sw.js` phải no-cache (PRM-172). |
| Google SSO popup hỏng | Thiếu `popupRedirectResolver` (PRM-167). |
| Route mới trả HTML SPA thay vì JSON | Route chưa có trong router của `worker/index.ts`, rơi xuống `proxyToOrigin`/fallback; hoặc code đặt nhầm vào `functions/` (bị bỏ qua). |

## 3. Sửa đúng gốc

- Sửa **nguyên nhân gốc**, không bọc `try/catch` nuốt lỗi, không `as any` hay `// @ts-ignore` để im typecheck.
- **Không** nới assertion, bỏ bước CI hay hạ cấp audit để làm xanh.
- Một lỗi thì một thay đổi nhỏ nhất đủ sửa. Không refactor kèm.

## 4. Xác minh lại (theo thứ tự, dừng ở bước đỏ đầu tiên)

```bash
npx tsc --noEmit
node scripts/audit-locale.mjs <files đã sửa>
node scripts/sync-architecture.mjs --check
npm run build:cloudflare
```

Lỗi API thì chạy thêm `ii` cho route đó. Sau khi push chỉ cần kiểm chứng nhẹ (GET trả đúng mã);
CI đỏ do chính mình push thì lặp lại các bước 1–4 tới khi xanh.

## 5. Dừng và báo cáo, không tự sửa, khi

- Cần secret hoặc quyền agent không có.
- Cách sửa phá hủy hoặc khó đảo ngược (xóa dữ liệu D1/R2, `reset --hard`, force push).
- Nghi ngờ lộ secret hoặc có lỗ hổng bảo mật chưa rõ mức độ.
- Lỗi nằm ngoài phạm vi prompt, hoặc nguyên nhân vẫn mơ hồ sau bước 1–2.

Báo cáo gồm: nguyên nhân gốc, dòng log làm bằng chứng, những gì đã thử, và lý do cụ thể không tự sửa.
