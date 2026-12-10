# Nhật kí lập trình: trích kiến trúc bố cục Pet Club thành hệ layout dùng chung [PRM-158]

## Vấn đề

Mỗi trang tự định nghĩa container, nhịp khoảng cách và panel riêng — thêm trang mới là thêm một biến thể layout. Yêu cầu: trích ngữ pháp không gian của `/pet-club` thành hệ dùng lại được, tuyệt đối không đổi màu của bất kỳ trang nào.

## Điều tra & Terminal Log

Audit cấu trúc Pet Club (`PetClubView.tsx`) và tách bạch hai nhóm token:

```
Root cadence        : space-y-5 (20px)
Hero                : strip 3px + p-4 sm:p-5, eyebrow mono 10px, subtitle max-w-[62ch]
Stat trio           : sm:grid-cols-3 gap-2, ô min-h-[64px] px-3 py-2.5
Split chính         : grid-cols-1 lg:grid-cols-2 gap-5 items-start
Section panel       : border 1px, header px-4 pt-4, thân 16px -> 20px
Màu bị loại trừ     : #4285F4 #34A853 #FBBC05 #EA4335 #137333 #E6F4EA ... (ghi trong layoutArchitecture.ts)
```

Trang đích ngoài `/focus`: landing `/`, `/pricing`, `/checkout`, `/blog`, `/user-guide`, `/pet-club` (nguồn), `/word-break`, Branding.

## Giải pháp & Kiến trúc

Codify thành `SITE_LAYOUT_TOKENS` (`src/lib/layoutArchitecture.ts`) và primitives thuần cấu trúc `src/components/layout/SiteLayout.tsx`: `SiteShell`, `ZoneStack`, `PageHero`, `SectionPanel`, `SplitGrid`, `StatTrio/StatCell`, `ActionRail`. Primitives không chứa mã hex nào — bề mặt dùng biến thừa hưởng `--ws-surface/--ws-border/--ws-ink/--ws-muted/--ws-accent/--ws-canvas` của trang chủ, nên áp dụng không thể nhuộm lại trang. Áp dụng thực tế đợt này: landing thay 6 container `max-w-[1100px]` trùng lặp bằng `SiteShell` (0 thay đổi pixel), Branding thêm mục “Kiến trúc Bố cục Toàn Dự án” gồm bảng spec đọc trực tiếp từ tokens, wireframe phân vùng cao cố định 320px bằng div thuần, nguyên tắc tách Layout khỏi Màu và trạng thái áp dụng từng trang; thêm alias `/shday-branding` (canonical giữ `/branding-identity`). Các vỏ trang còn lại chuyển tiếp theo đợt qua primitives — ghi rõ trong Branding thay vì tuyên bố đã xong toàn bộ.

## Kiểm chứng & Bài học

```
npx tsc --noEmit                    -> 0
npm run build                       -> built thành công
audit-locale (5 file)               -> 0 violations
grep hex trong SiteLayout.tsx       -> 0 (chỉ nằm trong danh sách đã loại trừ ở tokens)
git diff FocusCanvas.tsx / PetClubView -> rỗng
gh run list                         -> Deploy 48670392522 success
```

Bài học: tách “hình” khỏi “màu” bằng biến CSS thừa hưởng giúp một hệ layout dùng chung cho trang vừa refactor vừa giữ nguyên nhận diện — và danh sách màu bị loại trừ viết thành dữ liệu kiểm chứng được giá trị hơn mọi lời cam kết trong bình luận.

