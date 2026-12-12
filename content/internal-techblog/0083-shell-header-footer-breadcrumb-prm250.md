# Nhật kí lập trình: Header/Footer trên mọi trang và breadcrumb khớp đúng route (PRM-250)

## Vấn đề

Admin báo hai lỗi:

1. Header (`PN | Quick | + | VI/EN | cloud | FREE`) và footer cùng bottom nav (`Ghi chú | Trò chơi | Tập trung | Sao lưu | Pro`) không có mặt ở mọi trang.
2. Breadcrumb đôi khi hiện tên trang khác với trang đang mở.

## Điều tra & Terminal Log

Đọc shell trong `src/App.tsx`:

- Header, `SmartBreadcrumb`, `{siteFooter}` và `{bottomNav}` được render vô điều kiện trong nhánh shell.
- Ngoại lệ duy nhất là `state.activeTab === 'home' && !isExtension`, nhánh này render `HomeLandingView` với header riêng và **không có breadcrumb**.

```bash
grep -n "/ /pinnote" public/_redirects
# / /pinnote 301         ← từ PRM-244, `/` không còn là landing
sed -n 1655,1670p src/App.tsx
# if (strippedPath === '/') { history.replaceState(..., '/pinnote'); setCurrentPathname('/pinnote'); return; }
#   → đổi URL nhưng KHÔNG đổi activeTab
grep -n "onNavigate('home')" src/components/SmartBreadcrumb.tsx
# 107: onClick: () => onNavigate('home'),   ← gốc "Trang chủ"
```

Từ đó có chuỗi lỗi sau:

- Logo PN, gốc "Trang chủ" và nút `<` (cha là "Trang chủ") đều gọi `navigateToTab('home')`.
- Lệnh này push `/` và render landing (mất header PN và breadcrumb).
- Effect sau đó đổi URL thành `/pinnote` nhưng tab vẫn là `home`.
- Ngoài ra, `parseLocationRoute` fallback mọi route lạ về `home`.

Bottom nav: từ PRM-235, `/word-break` thay bộ ô chung bằng `gameNavItems` (Trang chủ / Giải đố chữ / Giải cứu thú / Pet Club / Pro), nên thanh đáy chung "biến mất" trên trang game.

Audit nhãn breadcrumb so với `SiteFooter`:

| Trang | Breadcrumb (cũ) | Footer / bottom nav |
|---|---|---|
| /features | iPhone Duo | Tính năng |
| /chrome-extension | Chrome Extension | Tiện ích Chrome |
| /blog | Tech Blog | Nhật ký kỹ thuật |
| /developers | Developer API | API lập trình viên |
| /changelog | Nhật ký thay đổi | Nhật ký cập nhật |
| /word-break/labubu | Labubu Pet Cuddle | Giải cứu thú |

Thêm một lỗi state cũ (stale): bấm Back từ `/word-break/labubu` về `/word-break` làm `routeSlug = null`, nhưng effect chỉ xử lý `'labubu' | 'wordbreak'`. Kết quả là Labubu vẫn ở trên màn hình và breadcrumb.

## Giải pháp & Kiến trúc

- **Route:**
  - `navigateToTab`: `home` được map về `notes`.
  - `parseLocationRoute` fallback trả `notes` + `/pinnote`.
  - Effect đồng bộ URL canonical hóa `/` và route lạ về `/pinnote` chỉ khi view đang là `notes`. Nhờ vậy URL, view và breadcrumb luôn khớp nhau.
- **Bottom nav:** `navItems = baseNavItems` trên mọi route. Đổi mini-game qua menu "Trò chơi" trên breadcrumb.
- **Mini-game:** `setMiniGameMode(routeSlug === 'labubu' ? 'labubu' : 'wordbreak')`.
- **SmartBreadcrumb:**
  - Gốc gọi `onNavigate('notes')`.
  - Nhãn được đồng bộ với footer.
  - Nút `<` trỏ tổ tiên bấm được gần nhất (các segment chỉ có menu thì bỏ qua).
  - Bài blog chưa tải tiêu đề thì hiện slug đã được làm đẹp.

## Kiểm chứng & Bài học

Render `SmartBreadcrumb` cho 30 route bằng `react-dom/server` (Vite SSR nạp module, React nạp native). Tất cả đều round-trip URL đúng, đúng số cấp và đúng đích của nút `<`:

```text
/themes            tab=themes  url→/themes            [2] Trang chủ·Home > Giao diện·Themes  (< Trang chủ)
/word-break/labubu tab=game    url→/word-break/labubu [3] Trang chủ·Home > Trò chơi·Games > Giải cứu thú·Animal Rescue
/checkout          tab=checkout url→/checkout         [3] … > Bảng giá·Pricing > Thanh toán·Checkout  (< Bảng giá)
/khong-ton-tai     tab=notes   url→/pinnote           [2] Trang chủ·Home > Workspace·Workspace
TSC=0 · audit-locale 60 file(s) 0 · ARCH=0 · BUILD=0
```

Bài học: khi một route bị 301 đi nơi khác, mọi state nội bộ trỏ về view cũ cũng phải được gỡ. Nếu chỉ đổi URL mà không đổi tab, URL và nội dung sẽ lệch nhau.
