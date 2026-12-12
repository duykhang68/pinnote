# Nhật kí lập trình: Hotfix /pinnote rớt về Hub, phải reload mới về Ghi chú (PRM-251)

## Vấn đề

Người dùng báo: dù URL là `https://shday.app/pinnote`, giao diện thỉnh thoảng hiện Hub/Marketplace ("Ba cách dùng PinNote ngay hôm nay") thay vì màn hình Ghi chú. Lỗi rõ nhất khi chuyển sang trang khác rồi "quay lại", và phải hard reload mới về đúng màn hình.

## Điều tra & Terminal Log

```bash
grep -rln "Ba cách dùng PinNote" src
# src/components/HomeLandingView.tsx      ← Hub = tab 'home'
```

Lần lượt loại trừ các nghi phạm:

- **Hydrate từ storage:** `VALID_TABS` trong `storageAdapter.ts` không chứa `home`, nên `activeTab` đã lưu không thể là `home`.
- **Đổi chủ tài khoản:** effect đổi chủ giữ nguyên `prev.activeTab`.
- **Listener `visibilitychange` (`App.tsx:978`):** chỉ revalidate role, không đụng tới tab.
- **`public/sw.js`:** `request.mode === 'navigate'` đi network-first, cache chỉ dùng khi offline; asset có tên hash; có `skipWaiting` + `clients.claim`. Service worker **không** phải nguyên nhân.

Nguyên nhân thật nằm ở breadcrumb. Ở mọi trang 2 cấp, ví dụ `/themes` = `Trang chủ > Giao diện`, nút `<` lấy segment cha là "Trang chủ", tức `onNavigate('home')`:

```text
navigateToTab('home') → pushState('/') → render HomeLandingView (Hub)
effect URL-sync: strippedPath === '/' → replaceState('/pinnote'), activeTab vẫn 'home'
→ thanh địa chỉ /pinnote, màn hình Hub
reload → parseLocationRoute('/pinnote') = notes → lên đúng Ghi chú
```

"Chập chờn" là vì lỗi chỉ xảy ra khi người dùng bấm `<`, "Trang chủ" hoặc logo PN. Bấm "Ghi chú" ở bottom nav thì vẫn đúng.

## Giải pháp & Kiến trúc

PRM-250 đã map `home` về `notes` ở mọi lối vào. PRM-251 tách hẳn điều kiện render:

- Bỏ nhánh `state.activeTab === 'home' && !isExtension ? <HomeLandingView/> : (…)`. Shell (header, breadcrumb, footer, bottom nav) giờ là view gốc **duy nhất**. Bỏ import nên Hub không còn nằm trong bundle; file component vẫn được giữ nếu sau này cần gắn route riêng.
- Thêm chốt chặn: một `useEffect` đưa mọi `activeTab === 'home'` còn sót về `notes` + `/pinnote`.

## Kiểm chứng & Bài học

```text
TSC=0 · audit-locale 0 · ARCH=0 · BUILD=0
Hub string in bundle: 0 file(s)
/            tab=notes url→/pinnote
/pinnote     tab=notes url→/pinnote
/themes  (< Trang chủ) → onNavigate('notes') → /pinnote
```

Kiểm chứng thực tế: vào `/themes`, bấm `<`, logo PN hoặc "Trang chủ". Kết quả phải là màn hình Ghi chú ngay, không cần reload.

Bài học: lỗi kiểu "chập chờn, reload thì hết" thường là **URL và state lệch nhau**: reload parse lại URL nên tự khỏi. Hãy tìm nơi URL bị đổi mà state không đổi theo, trước khi nghi tới cache hay service worker.
