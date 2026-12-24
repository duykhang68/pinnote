-- Super Prompt: thư viện prompt đã khử dữ liệu nhạy cảm.
-- Không bảng nào ở đây chứa bản gốc từ Google Sheets: chỉ có bản đã khử và SHA-256 của bản gốc.
-- No table here stores source text; only sanitized text and a SHA-256 of the source.
CREATE TABLE IF NOT EXISTS prompt_sources (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('prompts', 'dashboard')),
  locator_hash TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  last_synced_at INTEGER,
  last_total INTEGER NOT NULL DEFAULT 0,
  last_skipped INTEGER NOT NULL DEFAULT 0
);

-- kind = builtin: luật nằm trong code, luôn bật, chỉ để hiển thị. literal: cụm từ do admin quản lý.
CREATE TABLE IF NOT EXISTS sanitize_rules (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('builtin', 'literal')),
  pattern TEXT NOT NULL,
  match_mode TEXT NOT NULL DEFAULT 'loose' CHECK (match_mode IN ('loose', 'word')),
  placeholder TEXT NOT NULL CHECK (placeholder GLOB '<[A-Z]*>'),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  note TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  CHECK (kind = 'literal' OR enabled = 1)
);

CREATE TABLE IF NOT EXISTS prompt_topics (
  id TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_vi TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES prompt_sources (id),
  topic_id TEXT NOT NULL REFERENCES prompt_topics (id),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  preview_text TEXT NOT NULL DEFAULT '',
  sanitized_body TEXT NOT NULL,
  placeholders_json TEXT NOT NULL DEFAULT '[]',
  source_hash TEXT NOT NULL CHECK (length(source_hash) = 64),
  risk_level TEXT NOT NULL DEFAULT 'high' CHECK (risk_level IN ('low', 'medium', 'high')),
  risk_flags_json TEXT NOT NULL DEFAULT '[]',
  publish_status TEXT NOT NULL DEFAULT 'review_required' CHECK (publish_status IN ('approved', 'review_required', 'blocked')),
  reviewed_at INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  -- Chốt ở tầng dữ liệu: chưa có người duyệt thì chỉ bản rủi ro thấp mới được đăng.
  CHECK (publish_status <> 'approved' OR risk_level = 'low' OR reviewed_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_prompts_public ON prompts (publish_status, topic_id, position);

CREATE TABLE IF NOT EXISTS prompt_dashboard_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL REFERENCES prompt_sources (id),
  captured_at INTEGER NOT NULL,
  metric_group TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  metric_value REAL NOT NULL,
  UNIQUE (source_id, captured_at, metric_group, metric_key)
);

-- Thay cho sp_rentals. Không lưu email hay thông tin khách.
CREATE TABLE IF NOT EXISTS rental_sessions (
  checkout_id TEXT PRIMARY KEY,
  session_hash TEXT NOT NULL,
  product_id TEXT NOT NULL,
  hours REAL NOT NULL CHECK (hours > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'closed')),
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_rental_sessions_session ON rental_sessions (session_hash, status);
CREATE INDEX IF NOT EXISTS idx_rental_sessions_created ON rental_sessions (created_at);
INSERT OR IGNORE INTO rental_sessions (checkout_id, session_hash, product_id, hours, status, created_at, started_at, expires_at)
  SELECT checkout_id, session_hash, product_id, hours, status, created_at, started_at, expires_at FROM sp_rentals;

INSERT OR IGNORE INTO prompt_topics (id, name_en, name_vi, position) VALUES
  ('apple', 'iOS and macOS', 'iOS và macOS', 1),
  ('store', 'App Store release', 'Phát hành App Store', 2),
  ('ui', 'UI and UX', 'Giao diện và trải nghiệm', 3),
  ('payments', 'Payments', 'Thanh toán', 4),
  ('security', 'Sign-in and security', 'Đăng nhập và bảo mật', 5),
  ('infra', 'Deploy and infrastructure', 'Triển khai và hạ tầng', 6),
  ('content', 'Content and SEO', 'Nội dung và SEO', 7),
  ('agents', 'AI agent rules', 'Quy tắc cho AI agent', 8),
  ('fixes', 'Bug fixes', 'Sửa lỗi', 9),
  ('features', 'Features', 'Tính năng', 10);
