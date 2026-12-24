-- Thống kê truy cập nội bộ của shday.app. Không lưu query, cookie, user agent hay IP thô.
-- account_key: 'r-' + mã trình duyệt đã thuê, hoặc 'v-' + mã khách ẩn danh. Cả hai là bản băm.
CREATE TABLE IF NOT EXISTS usage_user_route_stats (
  account_key TEXT NOT NULL,
  path_key TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  total_ms INTEGER NOT NULL DEFAULT 0,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (account_key, path_key)
);
CREATE INDEX IF NOT EXISTS idx_usage_stats_hits ON usage_user_route_stats (hits);

-- Nhật ký ngắn hạn: tự xóa sau 30 ngày.
CREATE TABLE IF NOT EXISTS usage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_key TEXT NOT NULL,
  path_key TEXT NOT NULL,
  referrer_host TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_events_created ON usage_events (created_at);
CREATE INDEX IF NOT EXISTS idx_usage_events_ip ON usage_events (ip_hash, created_at);
