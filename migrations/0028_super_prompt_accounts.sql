-- Đăng nhập của khách và sổ đơn hàng Super Prompt. Chỉ thêm bảng.
-- Đơn chỉ giữ email dạng băm có muối (email_hash) và dạng che (email_hint). Email đầy đủ chỉ nằm trong phiên
-- đăng nhập đang mở, để hiện "đang đăng nhập bằng" và điền sẵn cho Polar; đăng xuất hoặc hết hạn là xóa.
CREATE TABLE IF NOT EXISTS super_prompt_user_sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  email TEXT NOT NULL,
  email_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sp_user_sessions_expiry ON super_prompt_user_sessions (expires_at);

-- email <-> checkout_id <-> order_id <-> payment_id. Lượt thuê nối qua rental_sessions.checkout_id.
CREATE TABLE IF NOT EXISTS super_prompt_orders (
  checkout_id TEXT PRIMARY KEY,
  order_id TEXT UNIQUE,
  payment_id TEXT,
  invoice_number TEXT,
  email_hash TEXT,
  email_hint TEXT NOT NULL DEFAULT '',
  session_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('open', 'pending', 'paid', 'partially_refunded', 'refunded')),
  amount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  refunded_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sp_orders_email ON super_prompt_orders (email_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_sp_orders_session ON super_prompt_orders (session_hash, created_at);
INSERT OR IGNORE INTO super_prompt_orders (checkout_id, order_id, session_hash, status, amount, currency, created_at, updated_at)
  SELECT checkout_id, order_id, session_hash, CASE WHEN revoked_reason = 'refund' THEN 'refunded' WHEN status = 'paid' THEN 'paid' ELSE 'open' END, 50000, 'vnd', created_at, created_at
  FROM rental_sessions WHERE session_hash NOT LIKE 'deleted-%';
