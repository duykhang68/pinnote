# Nhật kí lập trình: Giới hạn khách trên /pet-club — 3 lượt nựng và khóa "Chọn ra chuồng" (PRM-249)

## Vấn đề

Admin yêu cầu: trên `https://shday.app/pet-club`, người **chưa đăng nhập** chỉ được nựng Labubu tối đa 3 lần; từ lần thứ 4 phải chặn và mời đăng nhập. Khách cũng không được "mở chuồng". Người đã đăng nhập dùng bình thường, không bị giới hạn.

Điểm mơ hồ: trong code không có nút nào tên "mở chuồng". Sau PRM-233 (bỏ blind box), `/pet-club` chỉ còn các tương tác sau:

- bấm vào bé trên sân khấu → `handleCare('pet')`;
- 3 nút chăm sóc `feed` / `drink` / `pet`;
- nút **"Chọn ra chuồng"** trên thẻ trong tủ → `handleSelect(slug)`.

Agent hỏi lại, và admin chốt:

1. "Mở chuồng" = nút **Chọn ra chuồng**. Khách không dùng được nút này, chỉ xem bé mặc định đang ở chuồng.
2. Giới hạn 3 lượt **tính chung** cho cả bấm vào bé lẫn nút "Nựng", vì cả hai cùng gọi `handleCare('pet')`.

## Điều tra & Terminal Log

Làm trong worktree riêng, theo quy tắc mới:

```bash
git worktree add -b feat/pet-club-guest-limit /tmp/pinnote-wt-pet-club-guest-limit origin/main
grep -rniE "mở chuồng|open (the )?cage|cage" src/components/PetClubView.tsx src/lib/petClub aiblog
# → 0 kết quả; aiblog không còn mã pet-club
grep -n "ra chuồng\|handleSelect" src/components/PetClubView.tsx
# 178:  const handleSelect = (slug: string) => {
# 624:  {t('Chọn ra chuồng', 'Bring to camp')}
```

Cách nhận biết khách lấy từ `useWordBreakRetentionTotal(googleSub)`. Hook này trả `signedIn: Boolean(googleSub)`, và với khách thì không gọi mạng. Bé mặc định là `PET_CLUB_CHARACTERS[0]` = `labubu-macaron`.

Test helper bộ đếm với `localStorage` giả phát hiện một lỗ hổng: khi storage bị chặn (chế độ riêng tư), `recordGuestCuddle()` luôn trả về 1, nên khách nựng được vô hạn.

```text
no storage -> 0 1        # trước khi sửa
no storage seq -> 1,2,3,3,3   # sau khi truyền bộ đếm in-memory vào
```

## Giải pháp & Kiến trúc

- `src/lib/petClub/storage.ts`: thêm `GUEST_CUDDLE_LIMIT = 3`, `getGuestCuddleCount()` và `recordGuestCuddle(inMemory)`, lưu ở key `pinnote_pet_club_guest_cuddles_v1`.
  - Giá trị rác, giá trị âm hoặc bị sửa tay vượt mức đều bị kẹp về khoảng `0..3`.
- `src/components/PetClubView.tsx`:
  - `isGuest = !signedIn`. Với khách, `stagePet` bị ép về bé mặc định, và trạng thái "Đang trong chuồng" đi theo `stagePet`.
  - `handleCare('pet')` chặn lượt thứ 4: mở overlay mời đăng nhập và hiện toast. Lượt nựng chỉ được đếm khi thành công.
  - `handleSelect` chặn khách: nút trên thẻ đổi thành **"Đăng nhập để chọn"** (cùng `min-h-[32px]`) và gọi `onSignInGoogle`.
  - Chip "Khách · còn X/3 lượt nựng" và overlay đều `absolute` trong khung sân khấu cố định `h-[232px]`, nên **CLS = 0**. Overlay chỉ mở sau thao tác của người dùng, không tự bật.
  - Đăng nhập xong thì một effect đóng mọi lời mời.
- Mọi chuỗi mới đi qua `t(vi, en)`, VI trước.

Giới hạn ở đây chỉ là chốt mềm phía client: khách không có state phía server, nên xóa `localStorage` sẽ được 3 lượt mới.

## Kiểm chứng & Bài học

```text
TSC=0
[audit-locale] 60 file(s), 0 hard-coded JSX sentence(s)
ARCH=0   BUILD=0   dist/assets/PetClubView-*.js chứa pinnote_pet_club_guest_cuddles_v1
limit 3 counts 0,1,2,3,3,3 stored 3 · garbage -> 0 · negative -> 0 · tampered high -> 3
```

Bài học:

- Khi prompt dùng một khái niệm không có trong code ("mở chuồng"), hỏi lại **trước khi code** thay vì đoán.
- Bộ đếm phụ thuộc storage phải có phương án dự phòng in-memory, nếu không thì chế độ riêng tư sẽ vô hiệu hóa giới hạn.
