# Nhật kí lập trình #4: Silent Role Pre-Check — hết nhấp nháy “đang kiểm tra quyền” khi chuyển route [PRM-145]

Đăng nhập xong ở trang chủ, bấm sang Admin Zone lại thấy một thẻ 403 lóe lên rồi bị thay bằng giao diện admin thật — cảm giác như quyền bị kiểm tra lại từ đầu mỗi lần chuyển trang. Phiên này dựng một lớp pre-check im lặng dùng chung cho mọi role: quyền được xác minh một lần ở gốc ứng dụng, cache theo người dùng, và mọi điều hướng sau đó render ở frame đầu tiên.

## 1. Vấn đề — Problem

Người dùng đã đăng nhập Google SSO từ trang chủ, nhưng khi bấm vào `/orangev2` (Admin Zone), `/admin/internal-techblog` hay bất kỳ view bị khóa theo role nào, giao diện vẫn lóe lên một khối kiểm tra quyền/từ chối trước khi hiện nội dung thật. Ba khó chịu đi kèm: (1) nhấp nháy nội dung (flash) gây cảm giác app chưa sẵn sàng; (2) xô lệch layout khi thẻ 403 bị thay bằng giao diện đầy đủ; (3) người dùng thường xuyên phải tự hỏi “không biết đang kiểm tra hay bị cấm thật”.

Yêu cầu: xác minh role **một lần, im lặng, ở gốc** (`App`), lưu vào global store + cache ngắn hạn theo user, điều hướng sau đó render đồng bộ không flash; đồng thời backend vẫn tự enforce 401/403 trên mọi endpoint bảo vệ, độc lập hoàn toàn với trạng thái frontend.

## 2. Điều tra & Terminal Log — Investigation

### 2.1 Đọc guard hiện tại: thẻ 403 là “mặc định” trong lúc chờ profile

Guard của `AdminZoneView` trước phiên này là một điều kiện gộp duy nhất:

```tsx
if (!googleProfile || !googleProfile.isAdmin || role !== 'admin') {
  return (/* thẻ 403 AUTHORIZED ADMIN GOOGLE SSO REQUIRED */);
}
```

Trong khi đó `googleProfile` trong `App` khởi tạo là `null` và chỉ được điền khi Firebase `onAuthStateChanged` phân giải bất đồng bộ; `effectiveRole` lúc profile chưa về thì rơi xuống role sandbox (‘free’ mặc định). Hệ quả tất yếu: mọi lần mount Admin Zone trong lúc auth chưa kịp phân giải đều vẽ thẻ 403, rồi khi profile về thì thay bằng toàn bộ giao diện admin — chính là “flash” được mô tả. Điểm mấu chốt không nằm ở tốc độ Firebase, mà ở thiết kế: **trạng thái “chưa biết” bị gộp chung với trạng thái “bị từ chối”** trong cùng một nhánh render.

### 2.2 Backend chưa có endpoint role, nhưng đã có đủ dữ liệu để trả có thẩm quyền

Worker chưa có route `/api/auth/me`; các route bảo vệ hiện tại (`/api/analytics/*`, `/api/admin/internal-techblog`) tự verify Firebase token qua `verifyIdentity` và trả 401/403 theo allowlist `ADMIN_EMAILS`. Phía dữ liệu pro thì hoàn toàn suy ra được ở server: bảng `polar_payments` (migration 0001) lưu `google_sub`, `user_email`, `status`, `granted` — một truy vấn “đã có payment `paid` + `granted=1`” theo sub (hoặc email dự phòng) là đủ để xác định `isPro` có thẩm quyền, thay vì tin bất kỳ giá trị nào client tự báo.

### 2.3 Tracker là thước đo khách quan cho chính phiên này

Dòng `PRM-145` trong `Prompt_Archive` có sẵn từ trước khi code với `Status=not yet`. Đọc ngược bằng service account (đường JWT của Bài #2) trước khi push và sau khi CI chạy cho thấy trọn vòng đời: `not yet` → `ran / SUCCESS / Run Count 1 / LastRunInfo = … | 74962cf`. Tức là webhook của Bài #1 kiêm luôn vai trò “giấy chứng nhận” cho phiên: deploy nào gắn `[PRM-145]` xong là Sheet tự ghi nhận, không cần tin lời agent.

## 3. Giải pháp & Kiến trúc — Solution & Architecture

### 3.1 Backend: `GET /api/auth/me` — payload role có thẩm quyền, enforce không đổi

Endpoint mới trong `worker/index.ts`, đăng ký trước cụm proxy `/api/` và tái sử dụng đúng `verifyIdentity` của mọi route khác (kèm bổ sung trường `name` từ hồ sơ Firebase):

```json
{
  "authenticated": true,
  "user": { "id": "…", "email": "…", "name": "…" },
  "role": "admin | pro | free",
  "permissions": { "isAdmin": true, "isPro": true, "zones": ["orangev2", "internal-techblog", "admin", "pro-features"] },
  "verifiedAt": 1765400000000
}
```

`role=admin` khi token thuộc allowlist server; `isPro` suy từ `polar_payments` (`status='paid' AND granted=1`, tra theo `google_sub` trước rồi `user_email`); chưa xác thực trả `401 AUTH_REQUIRED` như mọi route khác. Quan trọng không kém: endpoint này **không cấp quyền thay** cho bất cứ route nào — `/api/admin/*` và các route analytics vẫn tự verify và trả 401/403 độc lập, frontend có bị sửa gian cũng không qua được cửa server.

### 3.2 Frontend: store `authRole` — cache tức thì + revalidation im lặng

`src/lib/authRole.ts` đóng gói ba việc: đọc/ghi cache `sessionStorage` theo khóa `pinnote_role_hydration_v1:<sub>` với TTL 10 phút; gọi `/api/auth/me` bằng Firebase ID token hiện tại; và ánh xạ payload thành `RoleHydrationState` thống nhất. `App` bootstrap đúng một lần khi phiên SSO phân giải:

- **Đăng nhập mới / hết cache:** gọi `/api/auth/me` chạy nền; mode offline thì fallback về phán quyết allowlist đồng bộ đã có sẵn trong profile. Trong lúc chờ, role-gated view chỉ hiện khung cố định — không chữ “đang kiểm tra”.
- **Đã có cache (điều hướng thông thường):** `useMemo` đọc cache ngay trong cùng render mà profile xuất hiện, nên `roleReady`/`roleIsAdmin` đúng từ frame đầu — điều hướng sang `/orangev2`, `/admin/internal-techblog` render thẳng nội dung, 0ms flash.
- **Stale-while-revalidate:** interval 5 phút + `visibilitychange` chạy lại `/api/auth/me` im lặng sau lưng trang hiện tại; chỉ khi server trả **401/403 rõ ràng** mới xóa cache và hạ trạng thái — mạng chập chờn không bao giờ đá người dùng ra khỏi trang đang xem.
- **Đăng xuất:** profile về `null` là xóa toàn bộ cache role ngay trong cùng effect, trước mọi render gate tiếp theo.

Bottom nav dùng chính store này để hiện mục Admin (badge bóng đèn), nên với admin đã pre-check, mục “Quản trị” đứng yên từ đầu — không còn cảnh bịa ra rồi biến mất theo nhịp phân giải auth.

### 3.3 Tách “chưa biết” khỏi “bị từ chối” ở guard AdminZone

Guard giờ có ba trạng thái tường minh: store đã xác nhận admin → render nội dung ngay; store còn `pending` → khung trắng cố định `min-h-[240px]` không một dòng chữ kiểm tra quyền (layout không nhảy vì khung giữ nguyên kích thước thẻ); store đã phân giải mà không phải admin → thẻ từ chối thật, và thẻ này được dịch đủ VI/EN (trước đây là tiếng Anh cứng — một bề mặt EN-only sót lại trong chính luồng vừa sửa). Nguyên tắc xuyên suốt: **chỉ khi backend hoặc store đã nói “không” rõ ràng mới được nói “không” với người dùng**; còn lại là im lặng giữ khung.

## 4. Kiểm chứng & Bài học — Verification & Takeaways

**Đã kiểm chứng thật trong phiên:**

```bash
$ npx tsc --noEmit        # exit 0 (sau 2 lỗi narrowing/profile sửa ngay trong phiên)
$ npm run build && npm run build:cloudflare   # ✓ built, worker OK
$ curl -s https://shday.app/api/auth/me
{"ok":false,"error":{"code":"AUTH_REQUIRED",…}}   # HTTP 401
$ curl -s -o /dev/null -w "%{http_code}" https://shday.app/api/admin/internal-techblog   # 401
```

- Lượt GitHub Actions của commit mang `[PRM-145]` kết thúc `completed success`; đọc ngược `Prompt_Archive` bằng service account xác nhận dòng `PRM-145`: `Status=ran`, `Result=SUCCESS`, `Run Count=1`, `LastRunInfo` chứa đúng short SHA của commit — tracker và endpoint mới cùng sống khỏe trên production.
- Giới hạn kiểm chứng cần nói thẳng: việc “render đồng bộ frame đầu tiên” được bảo đảm bằng cơ chế (cache đọc ngay trong render qua `useMemo`, pending chỉ còn khung rỗng không chữ) chứ phiên này không chạy đo đạc hình ảnh bằng trình duyệt tự động; cảm giác mượt cuối cùng vẫn nên được mắt người dùng thật xác nhận một vòng trên thiết bị của họ.

**Bài học rút ra:**

1. **Flash thường là lỗi mô hình trạng thái, không phải lỗi tốc độ.** Gộp “chưa biết” và “bị từ chối” vào một nhánh render khiến mọi độ trễ phân giải auth đều biến thành màn hình từ chối lóe lên. Tách ba trạng thái (pending / allowed / denied) tường minh là sửa gốc rễ.
2. **Pre-check chỉ đáng giá khi có cache dùng lại được.** Gọi `/api/auth/me` mỗi lần chuyển trang mà không cache thì vẫn là một round-trip chặn render; cache theo user + TTL ngắn + SWR nền mới biến nó thành chi phí trả một lần cho cả phiên.
3. **Server là nguồn sự thật duy nhất cho admin/pro.** Payload role cho frontend mượt mà điều hướng, nhưng mọi endpoint bảo vệ vẫn tự verify token và dữ liệu (`polar_payments`) phía server — frontend từng bị sửa hay cache cũ đều không mở được cửa nào.
4. **401/403 từ revalidation phải là tín hiệu cứng duy nhất để thu hồi UI.** Mạng chập chờn hay `/api/auth/me` tạm lỗi không bao giờ được phép đá người dùng khỏi trang đang xem; chỉ phản hồi phủ định tường minh của server mới hạ quyền.
5. **Đo vòng đời bằng hệ thống quan sát sẵn có.** Dòng `PRM-145` chuyển từ `not yet` sang `ran/SUCCESS` trong Sheet là bằng chứng độc lập, dễ kiểm chứng hơn bất kỳ lời khẳng định “đã xong” nào trong báo cáo.

Hàng đợi còn mở sau phiên này: batch CLS (khóa kích thước nút VI/EN và badge đồng bộ, `scrollbar-gutter` toàn cục, container khung chung) — đã khảo sát dở ở các phiên trước và sẽ xử lý tiếp theo đúng thứ tự đã hẹn, logic store vừa dựng cũng là nền sẵn cho batch đó đo “0px” một cách đáng tin.
