-- Hoàn tiền, chống sao chép và chặn truy cập của Super Prompt. Chỉ thêm bảng và cột.
-- Không lưu IP thô: ip_hash là SHA-256 có muối riêng, ip_hint chỉ giữ nửa đầu để admin nhận ra.
ALTER TABLE rental_sessions ADD COLUMN revoked_at INTEGER;
ALTER TABLE rental_sessions ADD COLUMN revoked_reason TEXT;

-- points = 0 là tín hiệu tham khảo (chuyển cửa sổ), không bao giờ dẫn tới chặn.
CREATE TABLE IF NOT EXISTS drm_violations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points >= 0),
  prompt_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drm_violations_session ON drm_violations (session_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_drm_violations_created ON drm_violations (created_at);

CREATE TABLE IF NOT EXISTS blocked_ips (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  ip_hint TEXT NOT NULL DEFAULT '',
  session_hash TEXT,
  reason TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  lifted_at INTEGER,
  lifted_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_ip ON blocked_ips (ip_hash, expires_at);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_session ON blocked_ips (session_hash, expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_at ON audit_logs (at);

-- Một dòng duy nhất: ngưỡng chặn và muối để băm IP (không bao giờ trả ra API).
CREATE TABLE IF NOT EXISTS drm_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  point_limit INTEGER NOT NULL DEFAULT 10,
  window_minutes INTEGER NOT NULL DEFAULT 15,
  block_hours INTEGER NOT NULL DEFAULT 24,
  ip_salt TEXT NOT NULL
);
INSERT OR IGNORE INTO drm_settings (id, ip_salt) VALUES (1, lower(hex(randomblob(32))));
