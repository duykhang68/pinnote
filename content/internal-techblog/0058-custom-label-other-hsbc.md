# Nhãn Khác cho nhập tự do trên HSBC Sao Kê: ô nhập + nút Lưu, chốt tối đa 25 ký tự theo UX

## Vấn đề

Picker gắn nhãn sao kê chỉ có danh sách cố định; nhãn "Khác" lưu nguyên văn chữ "Khác" nên vô dụng. Admin muốn: chọn Khác thì hiện ô cho nhập trực tiếp tên nhãn, nút nhỏ kế bên để lưu, và hỏi độ dài tối đa bao nhiêu ký tự là vừa đẹp theo UX (đầu phiên chốt 55 → 30 → cuối cùng 25).

## Điều tra & Terminal Log

- Luồng cũ: bấm category bất kỳ trong picker gọi thẳng `applyCategory`, Worker `handleNetlogCategory` whitelist cứng `NETLOG_CATEGORIES` — nhãn tự do bị 400 `INVALID_CATEGORY`.
- `categoryStyleFor` đã fallback về style "Khác" cho tên lạ nên hiển thị chip tự do không cần sửa style.
- Đo preset dài nhất: "Trả nợ tín dụng Sacombank" = 25 ký tự (2 preset tín dụng còn lại ≤20, các nhãn thường ≤12).
- Ước lượng chip 10px bold (~5,8px/ký tự + padding): 25 ký tự ≈161px (<50% hàng mobile 340px, cùng dòng với ngày giờ 19 ký tự mono ≈125px vẫn đủ dư địa cho dấu tiếng Việt); 30 ký tự ≈190px bắt đầu ép dòng.

## Giải pháp & Kiến trúc

1. **Client (`NetLogV2View.tsx`):** chọn "Khác" không lưu nữa mà mở ô nhập (autoFocus, `maxLength=25`, bộ đếm `x/25`) kèm nút **Lưu** nhỏ bên cạnh; Enter hoặc nút Lưu mới gọi `applyCategory` với tên đã trim. Nhãn tự do đã tồn tại được điền lại vào ô khi mở; chọn nhãn cố định khác thì đóng ô. Nút "Khác" active khi ô mở, đang lưu nguyên văn "Khác", hoặc giao dịch có nhãn tự do. Toast "Đã lưu nhãn thành công" + smart badge hoạt động như trước.
2. **Worker (`worker/index.ts`):** validation từ whitelist cứng → chấp nhận mọi tên không rỗng sau trim, tối đa 25 ký tự (endpoint đã khóa Admin); quá dài trả 400 `INVALID_CATEGORY` kèm thông điệp song ngữ.

## Kiểm chứng & Bài học

- `npx tsc --noEmit` xanh; `node scripts/audit-locale.mjs src/components/NetLogV2View.tsx` → 0 vi phạm.
- `npm run build:cloudflare` xanh ở cả hai nhịp (30 rồi 25). Commit `7a17bb8` và `dbd1b08` push `main`; Actions run `48929358301`, `48929492572` success.
- Production: `/hsbc-sao-ke` 200, `lang="en"`, chunk `NetLogV2View-GtyMKhpS.js` chứa ô nhập nhãn tự do; `_worker.js` chứa thông điệp "up to 25 characters".

Bài học: giới hạn độ dài nhãn nên suy từ bề mặt hiển thị thật (chip + dữ liệu cùng hàng trên mobile) và neo theo nhãn hệ thống dài nhất, thay vì chọn số tròn cảm tính — 50/55 ký tự thừa rất xa nhu cầu đặt tên phân loại, còn phá layout chip.
