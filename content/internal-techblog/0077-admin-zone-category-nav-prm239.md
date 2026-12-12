# Admin Zone: tìm kiếm lên đầu, lưới Category, Category > Sub một trang [PRM-239]

## Vấn đề

Trước khi tới nội dung làm việc, Admin Zone có **4 tầng tab/pill xếp chồng**:
1. dải Quick Publish (4 nút);
2. ô tìm kiếm + 3 nút ghim;
3. tablist 4 pillar;
4. thanh sub-view của từng pillar.

Riêng thanh sub-view là ~360 dòng JSX viết tay, mỗi nút một kiểu. Hệ quả: rối mắt, nhiều tầng điều hướng, và shortcut app public lẫn vào khu quản trị nội bộ.

## Điều tra & Terminal Log

- `grep -nE "^type |activePillar ===|contentView ===|apiView ==="` cho thấy 4 kiểu union: `ContentSubView` (7 giá trị dùng trong UI), `ApiSubView` (9), `PeopleSubView` (2), `AdsOpsSubView` (3), tổng 21 sub-view. Mỗi sub đều có `pushAdminSlug` riêng cho deep link `/admin/*`.
- `adminDestinations` (chỉ mục tìm kiếm cũ) có 22 mục, nhưng thiếu `funnel` và kết quả chỉ trỏ tới sub.
- Admin bị gate bằng Google SSO thật (`isAdmin = googleProfile.isAdmin && effectiveRole === 'admin'`, role xác thực từ server), nên không render được Admin Zone ở `vite preview` để chụp ảnh. Đã kiểm chứng bằng tsc/build/audit và đối chiếu cấu trúc dữ liệu.

## Giải pháp & Kiến trúc

- **`adminCategories`** là nguồn dữ liệu duy nhất: 4 Category × `subs[] {id, label, icon, keywords, active, select}`. Lưới Category, lưới Sub, breadcrumb và ô tìm kiếm đều đọc từ đây.
- **Ô tìm kiếm** nằm trong khung masthead ở trên cùng.
  - Lọc Category, "Category › Sub", Thông báo mới, Thông cáo mới, Bộ nhận diện, báo cáo nhân khẩu học, `/developers`.
  - Kết quả là dropdown `absolute z-30` nên gõ phím không đẩy layout (CLS 0).
  - Enter mở kết quả đầu, Esc xóa.
- **Lưới Category** `grid-cols-2 lg:grid-cols-4`, ô `h-[64px]` cố định, gồm icon, tên, số mục và bộ đếm.
- **Khối Sub-category:**
  - breadcrumb `h-[44px]` "Admin › Category › Sub", nút ← cuộn về lưới Category, nút tạo nhanh Thông báo/Thông cáo cho mục Nội dung;
  - lưới sub `h-[44px]` truncate, không tràn mép phải;
  - nội dung mở ngay bên dưới, trên cùng một trang.
- **Lối tắt app public** đặt thành section riêng ở cuối trang: Home, PinNote, Word Break, Focus, Pricing, Blog, User Guide, /developers, báo cáo nhân khẩu học.
- Kết quả file: −459/+298 dòng.

## Kiểm chứng & Bài học

- `tsc` OK, `vite build` OK, `audit-locale` 0 vi phạm, `arch:check` OK.
- Đủ 21/21 sub-view, slug deep link giữ nguyên, các panel nội dung không đổi.
- Bài học: điều hướng nhiều tầng viết tay dễ lệch nhau (search thiếu `funnel`). Gom về một mảng dữ liệu thì lưới, breadcrumb và search luôn khớp nhau.
