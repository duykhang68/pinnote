-- Mở rộng ui_translations (0013): thêm trạng thái bản dịch + bảng cấu hình
-- ngôn ngữ động phục vụ GET /api/i18n và dashboard /admin/i18n.
ALTER TABLE ui_translations
  ADD COLUMN status TEXT NOT NULL DEFAULT 'AUTO'
  CHECK (status IN ('AUTO', 'VERIFIED'));

CREATE TABLE IF NOT EXISTS ui_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO ui_settings (key, value) VALUES
  ('public_default_lang', 'en'),
  ('public_toggle_enabled', '1'),
  ('admin_lang_mode', 'vi-force'),
  ('i18n_version', '1')
ON CONFLICT(key) DO NOTHING;
