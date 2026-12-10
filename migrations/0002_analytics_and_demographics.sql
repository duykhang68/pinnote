-- First-party route traffic analytics + audience demographics (D1 pinnotedb).
-- Applied by CI (wrangler d1 migrations apply pinnotedb --remote) and locally.
-- Idempotent: safe to re-run. Zero fake data — rows are written only by the
-- live /api/track endpoint (worker/index.ts) from real visits.

CREATE TABLE IF NOT EXISTS route_pageviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  full_url TEXT NOT NULL DEFAULT '',
  visitor_hash TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  traffic_type TEXT NOT NULL CHECK (traffic_type IN ('human', 'googlebot', 'ai_bot', 'bot')),
  bot_name TEXT,
  referrer TEXT NOT NULL DEFAULT '',
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  device_type TEXT NOT NULL DEFAULT '',
  os TEXT NOT NULL DEFAULT '',
  browser TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_demographics (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  age_group TEXT NOT NULL DEFAULT 'Chưa cập nhật',
  birth_year INTEGER,
  gender TEXT NOT NULL DEFAULT 'Chưa cập nhật',
  location_city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  primary_device TEXT NOT NULL DEFAULT '',
  preferred_lang TEXT NOT NULL DEFAULT '',
  total_visits INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_spot_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  spot_id TEXT NOT NULL,
  campaign_name TEXT NOT NULL DEFAULT '',
  route_path TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'click')),
  traffic_type TEXT NOT NULL CHECK (traffic_type IN ('human', 'googlebot', 'ai_bot', 'bot')),
  visitor_hash TEXT NOT NULL DEFAULT '',
  user_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_route_pageviews_path_created ON route_pageviews(path, created_at);
CREATE INDEX IF NOT EXISTS idx_route_pageviews_traffic_created ON route_pageviews(traffic_type, created_at);
CREATE INDEX IF NOT EXISTS idx_ad_spot_events_spot_type_created ON ad_spot_events(spot_id, event_type, created_at);
