-- Mã giảm giá của Super Prompt. Chỉ thêm bảng. Polar giữ mã thật; bảng này nối mã với polar_discount_id.
-- value: percentage là basis points (10% = 1000); fixed là số tiền theo đơn vị nhỏ nhất của currency.
CREATE TABLE IF NOT EXISTS super_prompt_codes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('percentage', 'fixed')),
  value INTEGER NOT NULL CHECK (value > 0),
  currency TEXT NOT NULL,
  product_id TEXT,
  max_redemptions INTEGER,
  starts_at INTEGER,
  ends_at INTEGER,
  polar_discount_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'error', 'disabled')),
  error TEXT,
  redemptions INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (status <> 'synced' OR polar_discount_id IS NOT NULL)
);
-- Mã đã tắt thì được tạo lại; mã còn dùng thì chỉ có một.
CREATE UNIQUE INDEX IF NOT EXISTS idx_super_prompt_codes_live ON super_prompt_codes (code) WHERE status <> 'disabled';
