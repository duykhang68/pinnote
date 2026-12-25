-- Sản phẩm mà mã giảm giá áp dụng, dạng [{"id","name"}]. NULL là mọi sản phẩm trong tài khoản Polar.
-- product_id giữ nguyên cho bản cũ. Tên của các mã đã có được điền ở lần đối chiếu với Polar tiếp theo.
ALTER TABLE super_prompt_codes ADD COLUMN products TEXT;
UPDATE super_prompt_codes SET products = json_array(json_object('id', product_id, 'name', '')) WHERE product_id IS NOT NULL;
