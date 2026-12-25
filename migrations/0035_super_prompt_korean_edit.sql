-- Bài được sửa trong trang quản trị: giữ mã băm của bản Sheet lúc sửa. '' là chưa sửa.
-- Đồng bộ gặp đúng mã băm này nghĩa là Sheet chưa đổi, nên giữ bản đã sửa; khác thì theo Sheet.
ALTER TABLE korean_lessons ADD COLUMN sheet_hash TEXT NOT NULL DEFAULT '';
