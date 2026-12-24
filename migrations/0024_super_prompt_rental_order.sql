-- Đơn Polar đã mở lượt thuê, để webhook gửi lại nhiều lần cũng chỉ tính một lần. Chỉ thêm cột.
ALTER TABLE rental_sessions ADD COLUMN order_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_rental_sessions_order ON rental_sessions (order_id) WHERE order_id IS NOT NULL;
