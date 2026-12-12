# Báo cáo audit & tối ưu: HSBC Sao Kê V2 visual-first (655d266) và CWV Blog + nhãn Khác 75 ký tự

## Vấn đề

Ngày 12/12/2026 có hai workstream đã lên live nhưng báo cáo kiểm thử của chúng mới chỉ nằm rải rác trong các phiên chat và bài 0060–0065. Admin yêu cầu gom toàn bộ báo cáo audit & tối ưu mới nhất thành một bài duy nhất trong Admin Zone — kèm bảng kết quả theo mã test chuẩn ([INT-HSBC-001]..[INT-HSBC-003], [REG-HSBC-001], [FUNC-HSBC-001]..[FUNC-HSBC-002], [PERF-BLOG-001]..[PERF-BLOG-004], [FUNC-HSBC-005]..[FUNC-HSBC-006]), liên kết tham chiếu và danh sách việc còn mở.

Bảng gốc của các phiên trước không được lưu nguyên văn trong repo hay transcript cục bộ. Bài này dựng lại bảng từ bản ghi đã commit (`coding.md`, bài 0060–0065) và **chạy lại các phép kiểm chứng chỉ đọc** lúc 15:05–15:10 GMT+7 ngày 12/12 để mọi con số đều có bằng chứng hiện hành. Phần mô tả hạng mục của từng mã được dựng lại theo nội dung các bài trước; mục nào số liệu đã đổi sau báo cáo gốc thì ghi cả số cũ lẫn số mới.

## Điều tra & Terminal Log

Các lệnh đã chạy lại trong phiên này (không ghi dữ liệu, không tạo dòng test):

- `node scripts/verify-hsbc-math.mjs` → **42 PASS · 0 FAIL**. Tại commit `655d266` harness có 33 case (33/33 PASS); 9 case sau được thêm ở `f1a6e2d` (dedup + race nhãn) và `4406ceb` (biên độ dài nhãn 75/76/rỗng/25 tiếng Việt).
- `npm run ii -- --target=/hsbc-sao-ke --env=prod` → Run ID `RUN-20261212-150600-37d5`, **10 PASS · 0 FAIL · 2 SKIP** — trùng khớp kết quả ii lúc deploy `655d266`.
- `curl` production chưa đăng nhập: `/api/netlog/transactions` → 401, `/api/admin/internal-techblog` → 401, `/admin/internal-changelog` và `/admin/internal-techblog` → 200 (shell SPA, dữ liệu sau SSO).
- Main bundle đang phục vụ: `index-CFFU5pYY.js` **879.021B raw / 278.223B gzip** — khớp số đo lúc build (878.769B / 278.159B).
- Chunk production `NetLogV2View-CH_KmB_M.js` (56.477B) chứa `#F97316` ×2, `#C2410C` ×1, `#FFF7ED`, `#EA580C`, `onCompositionStart/End` và khối "Smart Advice" ×4.
- D1 `pinnotedb` (chỉ SELECT): `netlog_labels` 8 dòng / 8 `tx_id` duy nhất, 1 nhãn ghi sau deploy `655d266` (06:18Z), nhãn dài nhất hiện tại 25 ký tự; `stat_resets` có mốc `scope=netlog`, `reset_at=2026-12-12T06:43Z` — owner đã bấm Reset sau khi bản sửa Latest update lên live.

```bash
$ node scripts/verify-hsbc-math.mjs | tail -1
verify-hsbc-math: 42 PASS · 0 FAIL
$ npm run -s ii -- --target=/hsbc-sao-ke --env=prod | grep -E "Run ID|Tổng"
🪪 Run ID: RUN-20261212-150600-37d5 · Log: logs/test_intergration.log
Tổng: 10 PASS · 0 FAIL · 2 SKIP
$ curl -s -o /dev/null -w "%{http_code}" https://shday.app/api/netlog/transactions
401
```

## Giải pháp & Kiến trúc

### Workstream 1 — Audit HSBC Sao Kê + Smart Advice V2 visual-first (`655d266`)

Bề mặt: `/hsbc-sao-ke` (tab `netlog-v2`), D1 `pinnotedb · netlog_labels, stat_resets`. Luồng: Sheet HSBC → GAS `Code.gs` → Worker `handleNetlogTransactions` (merge nhãn D1, edge-cache 60s) → `NetLogV2View` (poll 60s, optimistic nhãn).

1. **Đồng bộ mốc Reset cho Latest update:** Latest update đọc `statsTransactions` thay vì toàn bộ `transactions` → sau Reset, counters và Latest cùng bắt đầu lại từ mốc `stat_resets(scope='netlog')`; ledger vẫn giữ toàn bộ lịch sử để truy vết.
2. **Phân loại theo `tx.type`:** thu/chi dựa trên IN/OUT thay vì `amount >= 0` — dòng 0₫ không còn bị tính vào thu nhập, áp dụng cả Summary lẫn Financial report.
3. **Làm tròn ₫ tại aggregation:** `Math.round` trên tổng để số thực từ Sheet không trôi float (lớp lỗi CWE-1339).
4. **Chống race poll 60s:** `load()` có sequence guard bỏ response cũ; `applyCategory` resolve xong áp lại nhãn lên state mới nhất (lớp lỗi CWE-362).
5. **Smart Advice V2 visual-first:** công thức và văn bản giữ nguyên; header có badge đếm tốt/cần chú ý, KPI cards có mini-bar, mỗi advice là thẻ có status tag + con số khóa lớn + mini-visual (delta bars, sparkline SVG, gauge burn, meter đệm, stack bar danh mục, compare bars lãi kép, thang CV), văn dài thu vào `<details>`. Khối V1 không đổi.
6. **Nối tiếp sau 655d266:** Worker dedup `tx_id` + snippet GAS quét trùng (`f1a6e2d`, sitemap `ecaaf2d`); bỏ telemetry chết gây 404 mỗi pageview (`67f21a9`).

Kết quả: **math audit 33/33 PASS** tại 655d266 (nay 42/42), **ii 10 PASS · 0 FAIL · 2 SKIP**.

### Workstream 2 — Bundle/CWV Blog + nhãn Khác 75 ký tự

1. **Changelog ra chunk lazy:** mảng `changelogData.generated` (~480KB) chỉ còn trong chunk Changelog/Admin; App đếm badge từ module `changelogCounts.generated.ts` (count + keys ~8,5KB) với cùng ngữ nghĩa dedup version/sourceSha (`5fd0553`).
2. **Thân bài 2 tầng:** seed metadata-only trong `adminStore`, body nạp lười theo (slug, lang) qua `import.meta.glob('?raw')` có cache promise (`src/lib/blogBodies.ts`).
3. **Overrides tách key riêng:** `pinnote_blog_posts_v1` (`src/lib/blogOverrides.ts`), nạp lười khi vào Blog/Admin, migrate từ key cũ lúc boot, merge theo slug giữ nguyên.
4. **Khử CLS:** article + Suspense fallback giữ `min-h` để footer luôn dưới fold khi chunk lazy mount (`8b75c0b`, `3905c79`).
5. **Số liệu:** main bundle **1458KB / 411KB gzip → 879KB / 278KB**; **CLS 0.116 → 0.008** (deep-link 390px); **LCP unthrottled 2460ms → 1024ms**.
6. **Nhãn Khác 75 ký tự (`4406ceb`):** `CUSTOM_LABEL_MAX_LENGTH` 25 → 75 ở client, Worker chặn `> 75` (song ngữ); nút Khác hot orange — viền `#F97316`, active nền `#C2410C`; slot cố định 40px + feedback 34px chống jitter; IME-safe theo composition. Harness **42 PASS**. Siết thêm IME/poll ở `2ff18f1`.

## Kiểm chứng & Bài học

### Bảng kết quả kiểm thử / audit

```text
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| Mã mục           | Hạng mục                 | Trạng thái | Bằng chứng                               | Mức độ  | CWE      | Đề xuất fix                                    |
+==================+==========================+============+==========================================+=========+==========+================================================+
| [FUNC-HSBC-001]  | Math audit harness độc   | PASS       | verify-hsbc-math.mjs tại 655d266: 33/33  | -       | -        | Không cần sửa. Giữ                             |
| (A1/A2)          | lập                      |            | PASS (rỗng, 0₫, thập phân, hoàn tiền,    |         |          | scripts/verify-hsbc-math.mjs làm cổng hồi quy: |
|                  |                          |            | biên reset, tháng nhuận,                 |         |          | chạy trước mọi commit chạm NetLogV2View.tsx    |
|                  |                          |            | velocity/slope/EMA/HHI/CV/FV). Chạy lại  |         |          | (effort S).                                    |
|                  |                          |            | 12/12 15:05: 42 PASS · 0 FAIL            |         |          |                                                |
|                  |                          |            | (+dedup/race/label)                      |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [INT-HSBC-001]   | Route /hsbc-sao-ke +     | PASS       | ii RUN-20261212-150600-37d5: 10 PASS · 0 | -       | -        | Không cần sửa. 2 SKIP của runner (UI           |
| (A1/B1/D1/I2)    | auth gate API trên prod  |            | FAIL · 2 SKIP; HTTP 200 · 219ms;         |         |          | interaction, test suites) là giới hạn          |
|                  |                          |            | lang="en"; 2/2 asset 200. GET            |         |          | HTTP-level, khép qua FUNC-HSBC-002/006.        |
|                  |                          |            | /api/netlog/transactions chưa đăng nhập  |         |          |                                                |
|                  |                          |            | → 401                                    |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [INT-HSBC-002]   | Reset ↔ counters ↔       | PASS       | 655d266: Latest đọc statsTransactions    | -       | -        | Không cần sửa. Ledger vẫn giữ toàn bộ lịch sử  |
| (C3/G2)          | Latest update cùng mốc   |            | thay transactions; harness biên reset    |         |          | để truy vết; giữ case biên reset trong         |
|                  |                          |            | PASS; D1 stat_resets scope=netlog        |         |          | harness.                                       |
|                  |                          |            | reset_at=2026-12-12T06:43Z (owner đã     |         |          |                                                |
|                  |                          |            | Reset sau deploy)                        |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [INT-HSBC-003]   | Trùng tx_id Sheet/GAS ↔  | SKIP       | D1: 8 nhãn / 8 tx_id duy nhất (PRIMARY   | -       | CWE-694  | Owner dán gas/check-duplicate-txids.gs vào     |
| (C3/G2)          | D1 netlog_labels         |            | KEY). Worker dedup theo messageId        |         |          | project GAS, chạy checkDuplicateTxIds_(); có   |
|                  |                          |            | (f1a6e2d). Phía Sheet chưa quét: agent   |         |          | trùng thì xoá dòng thừa trong Sheet (Worker đã |
|                  |                          |            | không có quyền đọc Sheet                 |         |          | chặn đếm trùng phía phục vụ). Effort S.        |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [REG-HSBC-001]   | Khối V1 giữ nguyên + hồi | PASS       | 655d266: deletions chỉ ở điểm sửa/tái    | -       | -        | Không cần sửa.                                 |
| (C1/C4)          | quy route khác           |            | trình bày V2; ii C1: /focus 200,         |         |          |                                                |
|                  |                          |            | /orangev2 301 → /admin/api/architecture; |         |          |                                                |
|                  |                          |            | chunk prod NetLogV2View-CH_KmB_M.js có   |         |          |                                                |
|                  |                          |            | "Smart Advice" ×4                        |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [FUNC-HSBC-002]  | Gắn/đổi nhãn dữ liệu     | SKIP       | Không có session Admin SSO trong môi     | -       | CWE-362  | Owner đăng nhập Admin, gắn nhãn 1 dòng, giữ    |
| (A4/C3)          | thật + optimistic qua    |            | trường agent. Harness race 4/4 PASS. D1: |         |          | tab ≥ 2 chu kỳ poll (≥ 120s), xác nhận badge   |
|                  | poll 60s                 |            | 1 nhãn ghi sau deploy 655d266 (06:18Z) → |         |          | không nháy về nhãn cũ; đối chiếu SELECT tx_id, |
|                  |                          |            | luồng server chạy, phần UI chưa quan sát |         |          | category, updated_at FROM netlog_labels ORDER  |
|                  |                          |            |                                          |         |          | BY updated_at DESC LIMIT 3. Effort S.          |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [PERF-BLOG-001]  | Main bundle (raw/gzip)   | PASS       | 1.457.931B / 411.277B → 878.769B /       | -       | -        | Không cần sửa. Khuyến nghị thêm ngân sách      |
|                  |                          |            | 278.159B (−39,7% / −32,4%) tại 5fd0553.  |         |          | bundle (fail build nếu main > 900KB raw) vào   |
|                  |                          |            | Đo lại prod 15:06: index-CFFU5pYY.js     |         |          | scripts/build-cloudflare-pages.mjs. Effort S.  |
|                  |                          |            | 879.021B / 278.223B gzip                 |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [PERF-BLOG-002]  | CLS deep-link mobile     | PASS       | 0.116 → 0.008 (390px deep-link); tối đa  | -       | -        | Không cần sửa.                                 |
|                  |                          |            | mọi cấu hình ≤ 0.014 (8b75c0b, 3905c79:  |         |          |                                                |
|                  |                          |            | min-h article + Suspense fallback giữ    |         |          |                                                |
|                  |                          |            | footer dưới fold)                        |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [PERF-BLOG-003]  | LCP deep-link            | PASS       | 2460ms → 1024ms (390) / 1040ms (1280),   | -       | -        | Không cần sửa.                                 |
|                  | unthrottled              |            | median 3 lần. Sau preload hero 2a71e8f:  |         |          |                                                |
|                  |                          |            | 848ms / 832ms                            |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [PERF-BLOG-004]  | LCP deep-link Fast3G +   | FAIL       | 2740ms (390) / 3580ms (1280) > ngưỡng    | Medium  | -        | (1) src/App.tsx ~L580: deep-link warm body cả  |
|                  | 4×CPU                    |            | 2500ms. Sau 2a71e8f: 2732ms / 2716ms —   |         |          | 'vi' lẫn 'en' — chỉ warm locale đang chọn,     |
|                  |                          |            | vẫn FAIL; main JS parse ~2145ms chiếm    |         |          | locale kia để idle. (2) Cần đo:                |
|                  |                          |            | cửa sổ throttle                          |         |          | src/lib/blogOverrides.ts (69 dòng) import tĩnh |
|                  |                          |            |                                          |         |          | thay dynamic import để bỏ 1 request chunk      |
|                  |                          |            |                                          |         |          | trong cửa sổ Fast3G. (3) Cần research thêm:    |
|                  |                          |            |                                          |         |          | prerender khung bài (title + hero) vào stub    |
|                  |                          |            |                                          |         |          | /blog/* và kiểm CLS khi React thay #root. Đo   |
|                  |                          |            |                                          |         |          | lại bằng scripts/verify-blog-perf.mjs. Effort  |
|                  |                          |            |                                          |         |          | M.                                             |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [FUNC-HSBC-005]  | Nhãn Khác 75 ký tự + hot | PASS       | Harness: 75 nhận / 76 từ chối / rỗng từ  | -       | -        | Không cần sửa cho phạm vi đã test; rủi ro NFC  |
| (A2)             | orange                   |            | chối (42 PASS). worker/index.ts L712     |         |          | xem FUNC-HSBC-006.                             |
|                  |                          |            | chặn > 75. Chunk prod: #F97316 ×2,       |         |          |                                                |
|                  |                          |            | #C2410C ×1, #FFF7ED, #EA580C             |         |          |                                                |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+
| [FUNC-HSBC-006]  | IME tiếng Việt/Hàn +     | SKIP       | Code IME-safe đã lên (4406ceb, 2ff18f1;  | -       | -        | Owner test tay Chrome/Safari macOS: Telex gần  |
| (A2/I2)          | jitter picker            |            | chunk prod có onCompositionStart/End).   |         |          | 75 ký tự, IME Hàn (한국어), Enter khi đang ghé |
|                  |                          |            | D1: nhãn dài nhất hiện tại 25 ký tự →    |         |          | p                                              |
|                  |                          |            | luồng 75 chưa có dữ liệu thật; cần       |         |          | không lưu, Escape 2 lần. Thêm case dán chuỗi   |
|                  |                          |            | browser + session Admin                  |         |          | NFD: client lẫn worker/index.ts L705/L712 đếm  |
|                  |                          |            |                                          |         |          | .length chưa normalize('NFC') → đề xuất        |
|                  |                          |            |                                          |         |          | normalize('NFC') trước khi đếm/lưu. Effort S.  |
+------------------+--------------------------+------------+------------------------------------------+---------+----------+------------------------------------------------+

Tổng: 8 PASS · 1 FAIL · 3 SKIP (12 mục)
```

### Coverage theo template [A1]–[I2]

```text
+----------+--------------------------------------+---------------------------------------------------------------+
| Nhóm     | Đã phủ                               | SKIP / chưa phủ + lý do                                       |
+----------+--------------------------------------+---------------------------------------------------------------+
| A        | A1, A2, A4                           | A3 negative ngoài biên độ dài: chưa chạy trên prod (POST cần  |
|          |                                      | session Admin)                                                |
| B        | B1 (route/asset/401), B2 (Polar 200) | B3/B4: không thuộc phạm vi audit toán/hiệu năng               |
| C        | C1, C4 (V1 + /focus + /orangev2)     | C3 SKIP: FUNC-HSBC-002, INT-HSBC-003 cần Admin/Sheet thật     |
| D        | D1 (API chưa đăng nhập → 401)        | D2–D7: chưa chạy lượt bảo mật cho POST category/stats-reset   |
| E        | —                                    | E1–E7: chưa chạy kịch bản khai thác — cần lượt ii bảo mật     |
|          |                                      | riêng (replay/race POST category, rate limit)                 |
| F        | F1 (race nhãn mô phỏng trong harness)| F2/F3: idempotency upsert nhãn chưa kiểm trên prod            |
| G        | G1 (DB health), G2 (dedup tx_id D1)  | G3: phiên này không tạo dữ liệu test → không có gì để dọn     |
| H        | —                                    | H1–H3: ngoài phạm vi                                          |
| I        | I2 (lang="en", IME/encoding một phần)| I2 đầy đủ (IME Việt/Hàn, NFC/NFD) chờ FUNC-HSBC-006           |
+----------+--------------------------------------+---------------------------------------------------------------+
```

Nhóm D/E chưa có FAIL vì **chưa được chạy**, không phải vì đã sạch — đây là khoảng trống cần một lượt `ii` bảo mật riêng cho `POST /api/netlog/transactions/category` và `POST /api/netlog/stats-reset`.

### Lỗ hổng / FAIL xếp theo mức độ

1. **[PERF-BLOG-004] — Medium — không map CWE (hiệu năng):** LCP deep-link Fast3G + 4×CPU 2740ms / 3580ms, sau preload hero (`2a71e8f`) còn 2732ms / 2716ms — vẫn trên ngưỡng 2500ms, không nới ngưỡng.

Rủi ro mới ghi nhận khi rà code (chưa kiểm chứng bằng test): luồng nhãn Khác đếm `category.length` theo code unit mà không `normalize('NFC')` ở cả client lẫn `worker/index.ts` (L705/L712) — chuỗi tiếng Việt dạng NFD (dán từ nguồn macOS) có thể vượt 75 sớm hoặc bị cắt mất dấu. Đưa vào kịch bản test tay FUNC-HSBC-006.

### Việc cần làm tiếp sau khi đăng

1. **Khép SKIP [FUNC-HSBC-002] & [INT-HSBC-003] bằng session Admin thật:** owner đăng nhập Admin trên `/hsbc-sao-ke`, gắn nhãn 1 dòng, giữ tab qua ≥ 2 chu kỳ poll (≥ 120s), xác nhận badge không nháy về nhãn cũ và D1 `netlog_labels.updated_at` khớp; dán `gas/check-duplicate-txids.gs` vào project GAS, chạy `checkDuplicateTxIds_()` để quét trùng phía Sheet.
2. **Xử lý [PERF-BLOG-004] cùng luồng nạp lười overrides:** (a) `src/App.tsx` ~L580 — deep-link đang warm body cả `vi` lẫn `en`, chỉ warm locale đang chọn; (b) đo tác động của dynamic import `src/lib/blogOverrides.ts` trong cửa sổ Fast3G (thử import tĩnh, module chỉ 69 dòng); (c) nghiên cứu prerender khung bài vào stub `/blog/*` có kiểm CLS. Nghiệm thu bằng `scripts/verify-blog-perf.mjs`, không nới ngưỡng 2.5s.
3. **Test tay [FUNC-HSBC-006]:** Chrome + Safari macOS — gõ Telex gần 75 ký tự, IME Hàn (한국어), Enter khi đang ghép không được lưu, Escape lần 1 nhường IME / lần 2 đóng ô, mở/đóng picker lặp lại không giật (DevTools Performance → Layout Shift), thêm case dán chuỗi NFD.

### Bài học

- Báo cáo kiểm thử phải được lưu nguyên văn ngay lúc chạy (log + bài viết), không chỉ trong chat — lần này phải dựng lại bảng từ bản ghi rời và chạy lại kiểm chứng mới có bằng chứng hiện hành.
- Số liệu audit thay đổi theo thời gian (33 → 42 case, 2740 → 2732ms): bài tổng hợp ghi cả mốc gốc lẫn số hiện tại thay vì chọn một con số đẹp.
- Nhóm C/D/E toàn PASS hoặc trống là tín hiệu chưa chạy đủ, không phải tín hiệu an toàn.

<!-- production-links-footer -->
---

## Liên kết Production / Nội bộ — Production / Internal links

- 🌐 **Production (công khai):** https://shday.app/hsbc-sao-ke · https://shday.app/blog/cve-vs-cwe-va-format-ma-dinh-danh-test (slug dùng cho harness CWV) · https://shday.app
- 🔒 **Nội bộ (Admin-only):** https://shday.app/admin/internal-techblog/hsbc-v2-blog-cwv-audit-report · https://shday.app/admin/internal-changelog
- ⚙️ **Backend / API (Admin SSO Bearer, chưa đăng nhập trả 401):** `GET https://shday.app/api/netlog/transactions` · `POST https://shday.app/api/netlog/transactions/category` · `POST https://shday.app/api/netlog/stats-reset` · `GET https://shday.app/api/admin/internal-techblog`
- 🗄️ **Cloudflare DB:** D1 `pinnotedb` · `netlog_labels`, `stat_resets` (chỉ đọc khi audit), `internal_techblog_posts` (ghi bài này). Không có migration.
- **GitHub commit — HSBC:** https://github.com/duykhang68/pinnote/commit/655d2661a4051fa43daf698c9d76da0cec4df220 · https://github.com/duykhang68/pinnote/commit/f1a6e2d61f87eb4d67c5d897f16f7d0171c889f4 · https://github.com/duykhang68/pinnote/commit/ecaaf2d2d63c3649f278d0b749efc14202ae7c2c · https://github.com/duykhang68/pinnote/commit/67f21a9b1c9b30493dd758c65aabe018f7a1d62a · https://github.com/duykhang68/pinnote/commit/4406ceb083aa5b3aee74bd4d39ff4761b1516bd9 · https://github.com/duykhang68/pinnote/commit/2ff18f14023550ffc514bcb21521c48434666665
- **GitHub commit — Blog CWV:** https://github.com/duykhang68/pinnote/commit/5fd0553adcf40dfcdbac9f8f61bf0fba16a03471 · https://github.com/duykhang68/pinnote/commit/8b75c0b8b7d110fd4c29f39e2b13065f715e553d · https://github.com/duykhang68/pinnote/commit/3905c793cdc7738f7bceabdc51d100bb4086a00d · https://github.com/duykhang68/pinnote/commit/2a71e8ff10a24ae93a573fa69a4f9c54f3c9f511
- **GitHub Actions run:** https://github.com/duykhang68/pinnote/actions/runs/48933357404 (655d266) · https://github.com/duykhang68/pinnote/actions/runs/48935793449 (ecaaf2d) · https://github.com/duykhang68/pinnote/actions/runs/48940132627 (67f21a9) · https://github.com/duykhang68/pinnote/actions/runs/48942453943 (5fd0553) · https://github.com/duykhang68/pinnote/actions/runs/48942695811 (8b75c0b) · https://github.com/duykhang68/pinnote/actions/runs/48942913529 (3905c79) · https://github.com/duykhang68/pinnote/actions/runs/48943435461 (4406ceb) · https://github.com/duykhang68/pinnote/actions/runs/48946324024 (2a71e8f + 2ff18f1)
- **Log test:** `logs/test_intergration.log` · Run ID `RUN-20261212-150600-37d5` (file cục bộ của máy chạy runner, không phục vụ công khai)
