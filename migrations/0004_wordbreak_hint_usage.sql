-- Word-Break daily hint usage (D1 pinnotedb).
-- Base limit 50 hints/day per signed-in user; users with complete
-- demographics in user_demographics get +10/day (60) automatically.
-- usage_date is the GMT+7 calendar day (YYYY-MM-DD).
CREATE TABLE IF NOT EXISTS word_break_hint_usage (
  user_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  hint_count INTEGER NOT NULL DEFAULT 0,
  bonus_applied INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, usage_date)
);
CREATE INDEX IF NOT EXISTS idx_hint_usage_date ON word_break_hint_usage(usage_date);
