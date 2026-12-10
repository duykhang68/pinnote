-- Retention Time ledger + exchange tiers (D1 pinnotedb, PRM-147).
-- Active seconds are synced from the /word-break HUD (visible tab only,
-- server-capped per sync). Redeemable balance is spent atomically on
-- exchange tiers that grant real, server-recognised perks:
--   hint_bonus     -> extra Word-Break hints pool (consumed by hint API)
--   pro_trial_days -> Pro trial window honoured by GET /api/auth/me
CREATE TABLE IF NOT EXISTS retention_balances (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  total_seconds INTEGER NOT NULL DEFAULT 0,
  available_seconds INTEGER NOT NULL DEFAULT 0,
  redeemed_seconds INTEGER NOT NULL DEFAULT 0,
  bonus_hints INTEGER NOT NULL DEFAULT 0,
  pro_trial_until TEXT,
  last_sync_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS retention_exchange_tiers (
  id TEXT PRIMARY KEY,
  cost_seconds INTEGER NOT NULL,
  reward_key TEXT NOT NULL,
  reward_value INTEGER NOT NULL,
  title_vi TEXT NOT NULL,
  title_en TEXT NOT NULL,
  description_vi TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS retention_redemptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  cost_seconds INTEGER NOT NULL,
  reward_key TEXT NOT NULL,
  reward_value INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_retention_redemptions_user
  ON retention_redemptions(user_id, created_at DESC);

INSERT OR IGNORE INTO retention_exchange_tiers
  (id, cost_seconds, reward_key, reward_value, title_vi, title_en, description_vi, description_en, sort_order, enabled)
VALUES
  ('hint_pack_20', 1800, 'hint_bonus', 20,
   'Gói 20 Hint Word-Break', '20 Word-Break hints pack',
   'Cộng 20 lượt Hint vào ngân hàng hint — dùng khi hết lượt ngày.', 'Adds 20 hints to your hint bank — spent after the daily limit runs out.', 1, 1),
  ('hint_pack_100', 7200, 'hint_bonus', 100,
   'Gói 100 Hint Word-Break', '100 Word-Break hints pack',
   'Cộng 100 lượt Hint vào ngân hàng hint — dùng khi hết lượt ngày.', 'Adds 100 hints to your hint bank — spent after the daily limit runs out.', 2, 1),
  ('pro_trial_1d', 43200, 'pro_trial_days', 1,
   'Pro dùng thử 1 ngày', '1-day Pro trial',
   'Mở khoá Pro 24 giờ ngay sau khi đổi (cộng dồn nếu còn hạn dùng thử).', 'Unlocks Pro for 24 hours right after redemption (stacks onto any remaining trial).', 3, 1),
  ('pro_trial_7d', 259200, 'pro_trial_days', 7,
   'Pro dùng thử 7 ngày', '7-day Pro trial',
   'Mở khoá Pro 7 ngày ngay sau khi đổi (cộng dồn nếu còn hạn dùng thử).', 'Unlocks Pro for 7 days right after redemption (stacks onto any remaining trial).', 4, 1);
