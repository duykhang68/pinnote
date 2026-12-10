-- Device-model + layout analytics for brand proposals (D1 pinnotedb).
-- IP is stored ONLY as a SHA-256 hash (ip_hash) — never the raw address.
-- device_model: iPhone / Samsung / Google Pixel / Xiaomi / Mac / Windows PC …
-- layout_mode: viewport bucket — single (<600) / duo (600–1023, iPhone Duo) / desktop (>=1024).
ALTER TABLE route_pageviews ADD COLUMN device_model TEXT NOT NULL DEFAULT '';
ALTER TABLE route_pageviews ADD COLUMN layout_mode TEXT NOT NULL DEFAULT '';
ALTER TABLE route_pageviews ADD COLUMN viewport_width INTEGER;
ALTER TABLE route_pageviews ADD COLUMN viewport_height INTEGER;
ALTER TABLE route_pageviews ADD COLUMN ip_hash TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_route_pageviews_device_created ON route_pageviews(device_model, created_at);
CREATE INDEX IF NOT EXISTS idx_route_pageviews_layout_created ON route_pageviews(layout_mode, created_at);
