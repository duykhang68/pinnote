# Nhật kí lập trình: sửa bộ đếm Changelog (0) về một nguồn duy nhất [PRM-157]

## Vấn đề

Nhãn footer hiển thị `Changelog (0)` dù trang `/changelog` liệt kê hàng chục bản phát hành — số đếm và danh sách thật không bao giờ khớp nhau.

## Điều tra & Terminal Log

Đếm ground-truth bằng code đã chạy:

```
npx tsx -> PUBLIC_COUNT=63
src/lib/adminStore.ts:159 -> changelogs: []
src/App.tsx:978 (trước vá) -> adminState.changelogs.filter(status==='published').length
ChangelogView.tsx          -> merge admin published + PUBLIC_CHANGELOG_ENTRIES, dedupe version/sourceSha
```

Nguyên nhân gốc: footer chỉ đếm nguồn admin (mặc định rỗng với mọi người dùng thường), còn trang dùng nguồn generated — hai nguồn sự thật khác nhau cho cùng một con số.

## Giải pháp & Kiến trúc

Trích logic merge + dedupe (admin thắng khi trùng `version`/`sourceSha`, sort `releaseDate` desc rồi `version` desc) thành builder dùng chung `buildPublicChangelogItems`/`countPublicChangelogEntries` trong `src/lib/publicChangelog.ts`. `ChangelogView` dùng lại builder để map locale; App tính `publishedChangelogCount` từ cùng nguồn bằng `useMemo` nên footer, header `/changelog` và danh sách render không thể lệch nhau nữa. Số hiển thị nằm trong span `tabular-nums` rộng cố định `min-w-[2ch]` để đổi độ rộng chữ số không xô layout (`CLS = 0`).

## Kiểm chứng & Bài học

```
npx tsx count test -> guest=63, thêm admin mới=64, trùng version=63, draft không tính -> CHANGELOG_COUNT_PASS
npx tsc --noEmit   -> 0
npm run build      -> built thành công
audit-locale       -> 0 violations
gh run list        -> Deploy 48669910965 success
```

Bài học: mọi “con số hiển thị” phải suy ra từ đúng hàm dựng danh sách mà người dùng nhìn thấy; đếm lại bằng một đường khác gần như chắc chắn sẽ lệch. Nguồn sự thật duy nhất + test đếm bằng code chạy thật rẻ hơn mọi lần rà soát tay.

