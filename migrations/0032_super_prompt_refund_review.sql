-- Quyết định của admin trên yêu cầu hoàn tiền. Chỉ thêm cột.
-- decided_rule: kết quả đối chiếu điều khoản lúc admin quyết định, vì `rule` đổi thành admin_approved / admin_rejected.
ALTER TABLE refund_requests ADD COLUMN decided_at INTEGER;
ALTER TABLE refund_requests ADD COLUMN decided_by TEXT;
ALTER TABLE refund_requests ADD COLUMN decided_note TEXT NOT NULL DEFAULT '';
ALTER TABLE refund_requests ADD COLUMN decided_rule TEXT;
