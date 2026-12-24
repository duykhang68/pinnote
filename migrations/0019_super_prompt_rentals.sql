-- Super Prompt (shday.app): prompt cho thuê theo giờ / prompts rented by the hour.
-- `preview` do người viết soạn riêng, không bao giờ cắt từ `body`.
CREATE TABLE IF NOT EXISTS sp_prompts (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  preview TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sp_prompts_list ON sp_prompts (status, position, title);

-- Một dòng cho mỗi lượt thanh toán. Thời gian là giây epoch của server.
-- session_hash = SHA-256 của cookie; không lưu email hay thông tin khách.
CREATE TABLE IF NOT EXISTS sp_rentals (
  checkout_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  product_id TEXT NOT NULL,
  hours REAL NOT NULL CHECK (hours > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'closed')),
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_sp_rentals_session ON sp_rentals (session_hash, status);
CREATE INDEX IF NOT EXISTS idx_sp_rentals_created ON sp_rentals (created_at);
