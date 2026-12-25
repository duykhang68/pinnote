-- Yêu cầu hoàn tiền của Super Prompt. Chỉ thêm bảng. Không lưu email: chỉ đối chiếu với Polar trong bộ nhớ.
-- pair_key: hai đơn trùng nhau, để không bao giờ hoàn cả hai.
CREATE TABLE IF NOT EXISTS refund_requests (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL CHECK (reason IN ('duplicate_payment', 'provider_fault')),
  note TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL CHECK (decision IN ('eligible', 'manual_review', 'ineligible')),
  rule TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('closed', 'waiting', 'refunding', 'refunded')),
  pair_key TEXT UNIQUE,
  refund_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  synced_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_refund_requests_updated ON refund_requests (updated_at);
-- Đếm số lần thử theo IP đã băm, để không ai dò được mã đơn. Tự dọn sau một ngày.
CREATE TABLE IF NOT EXISTS refund_attempts (
  ip_hash TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_refund_attempts ON refund_attempts (ip_hash, at);
