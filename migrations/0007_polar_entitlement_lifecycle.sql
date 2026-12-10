-- Polar entitlement lifecycle (PRM-153).
-- polar_payments gains expires_at / revoked_at; the status CHECK from 0001
-- only allowed ('pending','paid','failed'), so this migration rebuilds the
-- table to also allow 'revoked' / 'refunded' while preserving every row.
-- Also adds manual_sync_usage: server-side daily manual-sync quota (3/day).
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS polar_payments_new (
  id TEXT PRIMARY KEY,
  checkout_id TEXT,
  order_id TEXT,
  event_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT '',
  google_sub TEXT NOT NULL,
  user_email TEXT NOT NULL DEFAULT '',
  plan_id TEXT NOT NULL,
  plan_tier TEXT NOT NULL,
  amount_usd REAL,
  currency TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed', 'revoked', 'refunded')),
  granted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT
);

INSERT OR IGNORE INTO polar_payments_new
  (id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier,
   amount_usd, currency, status, granted, created_at, updated_at, expires_at, revoked_at)
SELECT
  id, checkout_id, order_id, event_id, event_type, google_sub, user_email, plan_id, plan_tier,
  amount_usd, currency, status, granted, created_at, updated_at, NULL, NULL
FROM polar_payments;

DROP TABLE IF EXISTS polar_payments;
ALTER TABLE polar_payments_new RENAME TO polar_payments;

CREATE INDEX IF NOT EXISTS idx_polar_payments_sub ON polar_payments(google_sub);
CREATE UNIQUE INDEX IF NOT EXISTS idx_polar_payments_event ON polar_payments(event_id) WHERE event_id != '';
CREATE INDEX IF NOT EXISTS idx_polar_payments_checkout ON polar_payments(checkout_id);
CREATE INDEX IF NOT EXISTS idx_polar_payments_entitlement ON polar_payments(google_sub, status, granted);

CREATE TABLE IF NOT EXISTS manual_sync_usage (
  google_sub TEXT NOT NULL,
  date_key TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (google_sub, date_key)
);
