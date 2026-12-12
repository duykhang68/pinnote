# Financial report V2 trên HSBC Sao Kê: lớp Smart Advice toán tài chính, khối cũ nguyên vẹn 0 deletions

## Vấn đề

Financial report bản đầu có 4 KPI, 2 thanh thu/chi, biểu đồ dòng tiền, top category và 3 Smart insights một dòng. Admin muốn nâng lên V2 "thông minh hơn" bằng nhiều Smart Advice dùng toán tài chính (tốc độ tăng/giảm tiền ra/vào, hàm mũ lũy tiến tiết kiệm…) để người dùng nhìn là thấy bức tranh tài chính rõ ràng — với điều kiện cứng: giữ nguyên toàn bộ những gì hiện có, không bỏ hay sửa.

## Điều tra & Terminal Log

- Toàn bộ Financial report ở `src/components/NetLogV2View.tsx`; report memo đã tính sẵn income/expense/net theo kỳ, chuỗi `daily` (≤30 ngày có giao dịch gần nhất), `byCategory`, `avgDailyExpense`, `daySpan`.
- Các chỉ số V2 khả thi từ dữ liệu này: tốc độ nửa kỳ, hồi quy tuyến tính trên dòng tiền ròng theo ngày, EMA, burn multiple, điểm hòa vốn theo ngày, đệm an toàn theo kỳ, tập trung danh mục (top-3/HHI), biến động thu nhập (CV), lũy tiến lãi kép với giả định minh họa.
- Ràng buộc "không sửa cũ" kiểm chứng được bằng `git diff --stat`: chỉ insertions.

## Giải pháp & Kiến trúc

1. **Additive thuần:** report memo chỉ bổ sung 3 trường dẫn xuất (`avgDailyNet`, `daySpan`, `byCategoryList`); mọi trường và khối UI cũ (KPI 5 cột gồm Daily, bars, chart, top category, 3 insights) giữ nguyên từng dòng — diff cuối 349 insertions / 0 deletions.
2. **Khối Smart Advice V2** ở cuối Financial report: dải 4 chỉ số (burn multiple, chi hòa vốn/ngày, xu hướng ròng/ngày có giao dịch, đệm an toàn của kỳ) + tối đa 8 lời khuyên có tiêu đề:
   - Tốc độ chi tiêu & tốc độ thu nhập: trung bình nửa sau vs nửa đầu kỳ (theo ngày có giao dịch), ngưỡng ±10%.
   - Xu hướng dòng tiền ròng: hệ số góc hồi quy tuyến tính + EMA(0,3) làm mượt nhiễu.
   - Burn multiple (chi/thu) và khoảng cách tới điểm hòa vốn `thu/daySpan`.
   - Đệm an toàn: tiền tích lũy kỳ ÷ chi trung bình ngày = số ngày chịu đựng nếu mất thu nhập.
   - Tập trung chi tiêu: top-3 share + HHI (tổng bình phương tỷ trọng danh mục).
   - Lũy tiến hàm mũ: thặng dư tháng × annuity factor ở lãi suất giả định 5%/năm, so với góp thẳng — ghi rõ là minh họa, không cam kết.
   - Độ ổn định thu nhập: CV = độ lệch chuẩn ÷ trung bình thu theo ngày.
3. Mọi lời khuyên có guard thiếu dữ liệu (nửa kỳ <4 ngày, thu = 0, thặng dư ≤0…) và chú thích cơ sở tính ngay trong khối; tone màu dùng lại hệ emerald/amber/xám cũ.

## Kiểm chứng & Bài học

- `npx tsc --noEmit` xanh; `node scripts/audit-locale.mjs src/components/NetLogV2View.tsx` → 0 vi phạm (phải đảo vế so sánh `1 < burnMultiple` vì audit bắt nhầm dấu `>` trong JS thành JSX text).
- `npm run build:cloudflare` xanh. Commit `0903e63` push `main`, Actions run `48929869512` success.
- Production: `/hsbc-sao-ke` 200, `lang="en"`, chunk `NetLogV2View-Divu_C4j.js` chứa đồng thời `Smart Advice V2`, `Burn multiple` và các dấu hiệu cũ (`netlog-latest`, `Mỗi ngày`).

Bài học: nâng cấp tính năng trên bề mặt đang chạy tốt nhất bằng lớp additive + bằng chứng diff 0 deletions; công thức nào đưa lên UI cũng phải có guard trường hợp biên và ghi rõ giả định, nếu không "thông minh" sẽ thành gây hiểu lầm.
