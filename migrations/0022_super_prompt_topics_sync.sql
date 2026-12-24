-- Phân loại theo Sheet và đồng bộ delta. Chỉ thêm cột, không xóa hay dựng lại bảng.
-- Sheet-based topics and delta sync. Additive only.
-- topic_id: chủ đề trên trang công khai. topic_slug: nhóm theo cột phân loại của Sheet (cho quản trị).
-- source_tag: nhãn gốc trong Sheet ĐÃ KHỬ, chỉ trang quản trị thấy. content_hash: SHA-256 của bản đã khử, để bỏ bản trùng.
ALTER TABLE prompts ADD COLUMN topic_slug TEXT REFERENCES prompt_topics (id);
ALTER TABLE prompts ADD COLUMN source_tag TEXT NOT NULL DEFAULT '';
ALTER TABLE prompts ADD COLUMN content_hash TEXT NOT NULL DEFAULT '';
UPDATE prompts SET topic_slug = topic_id WHERE topic_slug IS NULL;
CREATE INDEX IF NOT EXISTS idx_prompts_content ON prompts (content_hash);
CREATE INDEX IF NOT EXISTS idx_prompts_source ON prompts (source_id, source_hash);

ALTER TABLE prompt_sources ADD COLUMN source_key TEXT;
-- Mốc thời gian (ms) của yêu cầu đồng bộ gần nhất đã nhận; yêu cầu cũ hơn hoặc bằng bị từ chối.
ALTER TABLE prompt_sources ADD COLUMN sync_cursor INTEGER NOT NULL DEFAULT 0;
-- Số dòng đã báo thay đổi nhưng chưa nhận được nội dung; khác 0 là lần đồng bộ còn dở.
ALTER TABLE prompt_sources ADD COLUMN sync_pending INTEGER NOT NULL DEFAULT 0;
ALTER TABLE prompt_sources ADD COLUMN last_inserted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE prompt_sources ADD COLUMN last_updated INTEGER NOT NULL DEFAULT 0;
ALTER TABLE prompt_sources ADD COLUMN last_failed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE prompt_sources ADD COLUMN last_error TEXT;
ALTER TABLE prompt_sources ADD COLUMN triggered_at INTEGER NOT NULL DEFAULT 0;
INSERT OR IGNORE INTO prompt_sources (id, label, kind, locator_hash) VALUES
  ('ios', 'Prompt iOS', 'prompts', ''), ('general', 'Prompt chung', 'prompts', ''), ('dashboard', 'Thống kê', 'dashboard', '');
UPDATE prompt_sources SET source_key = CASE id WHEN 'ios' THEN 'ios' WHEN 'general' THEN 'all_code' WHEN 'dashboard' THEN 'smart_dashboard' END;
CREATE UNIQUE INDEX IF NOT EXISTS idx_prompt_sources_key ON prompt_sources (source_key);

INSERT OR IGNORE INTO prompt_topics (id, name_en, name_vi, position) VALUES
  ('ios-build', '01 Zero to build', '01 Dựng app', 11),
  ('ios-compliance', '02 Compliance', '02 Tuân thủ', 12),
  ('ios-monetization', '03 Monetization', '03 Kiếm tiền', 13),
  ('ios-submission', '04 Submission', '04 Nộp duyệt', 14),
  ('ios-post-launch', '05 Post-launch', '05 Sau phát hành', 15);
