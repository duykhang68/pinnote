-- Trạng thái mà Sheet ghi ở lần đồng bộ trước. Sheet không đổi thì đồng bộ giữ lựa chọn của nút Publish / Archive.
ALTER TABLE korean_lessons ADD COLUMN sheet_status TEXT NOT NULL DEFAULT 'draft';
