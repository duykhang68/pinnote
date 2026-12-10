-- PinNote durable data on Cloudflare D1 (database: pinnotedb).
-- Applied by CI (wrangler d1 migrations apply pinnotedb --remote).
-- Idempotent: safe to re-run.
CREATE TABLE IF NOT EXISTS polar_payments (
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
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  granted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_polar_payments_sub ON polar_payments(google_sub);
CREATE UNIQUE INDEX IF NOT EXISTS idx_polar_payments_event ON polar_payments(event_id) WHERE event_id != '';

CREATE TABLE IF NOT EXISTS processed_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL DEFAULT '',
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS route_tracking_events (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  path TEXT NOT NULL,
  tab TEXT NOT NULL DEFAULT '',
  sub TEXT,
  session_id TEXT NOT NULL DEFAULT '',
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_route_tracking_code ON route_tracking_events(code);
CREATE INDEX IF NOT EXISTS idx_route_tracking_ts ON route_tracking_events(ts);

CREATE TABLE IF NOT EXISTS guide_download_logs (
  id TEXT PRIMARY KEY,
  tracking_code TEXT NOT NULL,
  guide_role TEXT NOT NULL,
  format TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  user_plan_tier TEXT NOT NULL DEFAULT '',
  download_url TEXT NOT NULL DEFAULT '',
  downloaded_at TEXT NOT NULL,
  surface TEXT NOT NULL DEFAULT 'pwa',
  origin TEXT NOT NULL DEFAULT 'api',
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_guide_downloads_sub ON guide_download_logs(user_sub);

CREATE TABLE IF NOT EXISTS direct_ads_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Account vault: one JSON snapshot of the signed-in user's workspace (notes
-- are written straight to D1; local-first copy on the device stays authoritative offline).
CREATE TABLE IF NOT EXISTS account_vaults (
  google_sub TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  plan_tier TEXT NOT NULL DEFAULT 'free',
  vault_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- Media (images/audio/video) live in R2 (bucket: pinnote-media); D1 keeps the index.
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  owner_sub TEXT NOT NULL,
  filename TEXT NOT NULL DEFAULT '',
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_owner ON media_assets(owner_sub);
