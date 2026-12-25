-- Khóa tiếng Hàn: bán theo từng bài, 1 giờ một lượt. Chỉ thêm bảng.
-- Nội dung lấy từ tab KOREAN COURSE; mỗi bài có một sản phẩm Polar riêng.
CREATE TABLE IF NOT EXISTS korean_lessons (
  lesson_id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '',
  summary_preview TEXT NOT NULL DEFAULT '',
  content_markdown TEXT NOT NULL,
  duration_hours INTEGER NOT NULL DEFAULT 1 CHECK (duration_hours BETWEEN 1 AND 24),
  price_vnd INTEGER NOT NULL DEFAULT 200000 CHECK (price_vnd > 0),
  polar_product_id TEXT UNIQUE,
  drm_enabled INTEGER NOT NULL DEFAULT 1 CHECK (drm_enabled IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  sync_error TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  CHECK (sync_status <> 'synced' OR polar_product_id IS NOT NULL)
);

-- Một dòng cho mỗi lượt thanh toán, gắn với đúng một bài. session_id là SHA-256 của cookie.
-- buyer_email chỉ giữ dạng che (m***@example.com). 'pending' là đang chờ trả tiền.
CREATE TABLE IF NOT EXISTS korean_lesson_rentals (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL REFERENCES korean_lessons (lesson_id),
  session_id TEXT NOT NULL,
  buyer_email TEXT NOT NULL DEFAULT '',
  product_id TEXT NOT NULL,
  hours INTEGER NOT NULL CHECK (hours > 0),
  checkout_id TEXT NOT NULL UNIQUE,
  order_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'refunded')),
  started_at INTEGER,
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK (status <> 'active' OR expires_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_korean_rentals_session ON korean_lesson_rentals (session_id, lesson_id, status);
CREATE INDEX IF NOT EXISTS idx_korean_rentals_created ON korean_lesson_rentals (created_at);
