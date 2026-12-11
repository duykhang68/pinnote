CREATE TABLE IF NOT EXISTS monetization_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_name TEXT NOT NULL,            -- paywall_impression | paywall_click | checkout_start | checkout_complete | trial_redeem | trial_expire
  user_sub TEXT,                       -- Google sub (NULL nếu chưa đăng nhập)
  anon_id TEXT,                        -- UUID lưu ở localStorage
  gate TEXT,                           -- focus | themes | snapshot | api | pdf | note_limit | ads
  plan_id TEXT,                        -- monthly | yearly | student | pack-3 | lifetime | petclub-half | petclub-full
  provider TEXT,                       -- polar | vietqr | retention
  route TEXT,                          -- /pinnote, /pricing, /word-break/labubu...
  meta_json TEXT,                      -- JSON phụ (amount_usd, tier_days, ref_code... — KHÔNG lưu PII)
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_monetization_event_time ON monetization_events (event_name, created_at);
CREATE INDEX IF NOT EXISTS idx_monetization_user_time ON monetization_events (user_sub, created_at);
CREATE INDEX IF NOT EXISTS idx_monetization_gate_plan ON monetization_events (gate, plan_id, created_at);
