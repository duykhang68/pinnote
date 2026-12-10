---
title: "Prompt như một hợp đồng: 5 mẫu để AI không bịa"
description: "Năm cấu trúc prompt biến yêu cầu mơ hồ thành hợp đồng kiểm chứng được: schema, ví dụ biên, quyền từ chối, định dạng lỗi và eval tự động."
date: 2026-12-05
updated: 2026-12-06
tags: Prompt Engineering, AI, LLM
featured: false
author: AIBLOG Editorial
---

Prompt tệ nhất không phải prompt ngắn. Nó là prompt **không thể sai** — không có định dạng đầu ra, không có ví dụ về trường hợp biên, không nói model được phép từ chối. Khi tích hợp vào sản phẩm, bạn nhận về JSON không parse được, câu trả lời tự tin nhưng sai, hoặc một vòng lặp retry đốt token.

Cách tôi xử lý là coi prompt như một **hợp đồng**: đầu vào, đầu ra, điều kiện hợp lệ, cách báo lỗi. Dưới đây là năm mẫu tôi dùng lặp lại, kèm lý do và đoạn code kiểm tra.

## 1. Hợp đồng schema trước, văn xuôi sau

Đừng mô tả định dạng bằng lời. Đưa schema thật, và nói rõ điều gì xảy ra khi không khớp:

```text
Bạn trích xuất dữ liệu từ email đặt hàng.

Trả về DUY NHẤT một JSON object khớp schema:
{
  "order_id": string | null,
  "customer": { "name": string, "email": string | null },
  "items": [{ "sku": string, "quantity": integer }],
  "confidence": number  // 0..1
}

Quy tắc:
- Không thêm field ngoài schema.
- Nếu không tìm thấy order_id, dùng null; không bịa.
- Nếu email không hợp lệ, dùng null.
- Nếu không thể trích xuất, trả {"error":"unparseable"}.
```

Sau đó kiểm tra bằng code, không bằng mắt:

```ts
function validateExtraction(value: unknown): value is Extraction {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (!('order_id' in v)) return false;
  if (typeof v.confidence !== 'number' || v.confidence < 0 || v.confidence > 1) return false;
  if (!Array.isArray(v.items)) return false;
  return v.items.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const i = item as Record<string, unknown>;
    return typeof i.sku === 'string' && Number.isInteger(i.quantity) && (i.quantity as number) > 0;
  });
}
```

Nếu validation thất bại, retry **một lần** với thông điệp lỗi cụ thể. Retry vô hạn chỉ làm tăng chi phí và che giấu lỗi schema.

## 2. Ví dụ biên quan trọng hơn ví dụ đẹp

Few-shot với ba ví dụ “happy path” dạy model những gì nó đã biết. Ví dụ có giá trị là **trường hợp biên**: thiếu field, mâu thuẫn, ngôn ngữ trộn, đơn vị khác nhau.

```text
Ví dụ 1 — đủ dữ liệu:
Input: "Order A-1042 for Linh, 2x SKU-9"
Output: {"order_id":"A-1042","customer":{"name":"Linh","email":null},"items":[{"sku":"SKU-9","quantity":2}],"confidence":0.92}

Ví dụ 2 — thiếu mã đơn:
Input: "Chị Mai muốn mua 1 gói cà phê"
Output: {"order_id":null,"customer":{"name":"Mai","email":null},"items":[],"confidence":0.35}

Ví dụ 3 — mâu thuẫn số lượng:
Input: "3 hộp nhưng khách ghi 2"
Output: {"order_id":null,"customer":{"name":"","email":null},"items":[],"confidence":0.1,"error":"conflicting_quantity"}
```

Ví dụ 2 và 3 dạy model rằng **confidence thấp và lỗi rõ ràng** là đầu ra hợp lệ. Nếu chỉ có ví dụ 1, model sẽ luôn trả về confidence 0.9 và bịa `order_id`.

## 3. Cho model quyền từ chối

Trong RAG hoặc trợ lý tài liệu, câu trả lời đúng nhất thường là “tôi không biết”. Hãy viết điều đó vào hợp đồng:

```text
Bạn trả lời câu hỏi dựa trên CONTEXT.
- Nếu CONTEXT không chứa câu trả lời, trả đúng câu: "Tôi không tìm thấy trong tài liệu."
- Không dùng kiến thức bên ngoài CONTEXT.
- Không suy đoán tên người, số liệu, ngày tháng.
- Nếu câu hỏi mơ hồ, hỏi lại một câu ngắn; không tự chọn cách hiểu.
```

Điều này nghe hiển nhiên, nhưng nếu không có câu từ chối **cố định**, model sẽ nghĩ ra một câu trả lời nghe hợp lý. Một câu từ chối cố định còn giúp bạn đếm tỷ lệ “không tìm thấy” trong log — một tín hiệu chất lượng retrieval.

## 4. Định dạng lỗi như một phần của API

Đừng để lỗi biến thành chuỗi tự do. Định nghĩa mã lỗi:

```json
{
  "error": "missing_customer_email",
  "field": "customer.email",
  "retryable": false,
  "hint": "Ask the customer to confirm their email."
}
```

Prompt:

```text
Nếu không thể hoàn thành, trả về object lỗi:
{"error": "<snake_case>", "field": "<json.path hoặc null>", "retryable": true|false, "hint": "<một câu>"}
Các mã hợp lệ: missing_required_field, invalid_enum, conflicting_values, unsupported_language, unparseable.
Không trả cả kết quả và lỗi trong cùng một object.
```

UI có thể hiển thị `hint`, backend có thể quyết định retry dựa trên `retryable`, và log có thể nhóm theo `error`. Một schema lỗi tốt biến hallucination thành dữ liệu vận hành.

## 5. Eval trước khi đổi prompt

Mỗi lần sửa prompt, chạy cùng một bộ eval. Tối thiểu:

```ts
type EvalCase = {
  input: string;
  expect: (output: unknown) => boolean;
  tags: string[];
};

const cases: EvalCase[] = [
  {
    input: 'Order A-1042 for Linh, 2x SKU-9',
    expect: (out) => isExtraction(out) && out.order_id === 'A-1042',
    tags: ['happy'],
  },
  {
    input: 'Chị Mai muốn mua 1 gói cà phê',
    expect: (out) => isExtraction(out) && out.order_id === null && out.confidence < 0.5,
    tags: ['missing-id'],
  },
  {
    input: '3 hộp nhưng khách ghi 2',
    expect: (out) => isExtraction(out) && out.error === 'conflicting_quantity',
    tags: ['conflict'],
  },
];
```

Chạy 20–50 case, lưu kết quả theo phiên bản prompt. Đừng so sánh bằng cảm giác “bản mới có vẻ tốt hơn”. Prompt version phải nằm trong cache key và trong log, như bài trước đã nói.

## Bảng chọn mẫu theo tình huống

| Tình huống | Mẫu nên dùng | Dấu hiệu thiếu |
|---|---|---|
| Trích xuất dữ liệu | Schema + validation + error object | JSON parse lỗi, field thừa |
| Hỏi đáp tài liệu | Context-only + refusal + citation | Câu trả lời ngoài tài liệu |
| Phân loại | Enum đóng + confidence + “other” | Model tự tạo nhãn mới |
| Tóm tắt | Độ dài + đối tượng đọc + điều cấm | Tóm tắt dài hơn bản gốc |
| Sinh code | Ngôn ngữ + phiên bản + test case | Code chạy được nhưng sai API |

## Ba lỗi tôi đã mắc

- **Đặt “Be concise” mà không đặt giới hạn.** Model chọn “concise” theo cách của nó; hãy đặt `max_words` hoặc `max_tokens`.
- **Retry khi validation lỗi mà không đổi prompt.** Cùng một input, cùng một prompt, model có thể lặp lại cùng lỗi. Retry chỉ có ích khi bạn thêm thông tin lỗi cụ thể.
- **Đánh giá bằng một case duy nhất.** Một case đẹp không chứng minh prompt hoạt động trên dữ liệu thật.

Prompt tốt không phải là prompt dài. Nó là prompt có **điều kiện biên được viết ra**, có **đầu ra kiểm tra được**, và có **bộ eval chạy lại được** sau mỗi thay đổi.
