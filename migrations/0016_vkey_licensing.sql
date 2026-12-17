-- VKey (macOS) licensing: server-authoritative 14-day trial + Polar paid license.
-- The trial row is created once per device fingerprint and never reset.
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS vkey_licenses (
  device_fingerprint TEXT PRIMARY KEY,
  plan TEXT NOT NULL CHECK (plan IN ('free_trial', 'paid_polar')),
  trial_started_at TEXT NOT NULL,
  trial_expires_at TEXT NOT NULL,
  paid_expires_at TEXT,
  license_key_hash TEXT,
  polar_customer_id TEXT,
  binary_hash TEXT NOT NULL DEFAULT '',
  app_version TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vkey_rate_limits (
  ip_hash TEXT NOT NULL,
  minute_bucket INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash, minute_bucket)
);

CREATE INDEX IF NOT EXISTS idx_vkey_rate_limits_bucket ON vkey_rate_limits(minute_bucket);
