-- Mỗi lượt thuê chỉ mở đúng một prompt. prompt_id trống thì không mở gì.
-- Phiên thanh toán mở từ trước không biết là của prompt nào: đóng lại; nếu vẫn được trả tiền thì ghi nhật ký để hoàn.
ALTER TABLE rental_sessions ADD COLUMN prompt_id TEXT;
CREATE INDEX IF NOT EXISTS idx_rental_sessions_prompt ON rental_sessions (session_hash, prompt_id, status);
UPDATE rental_sessions SET status = 'closed', revoked_at = created_at, revoked_reason = 'no_prompt' WHERE status = 'pending' AND prompt_id IS NULL;
