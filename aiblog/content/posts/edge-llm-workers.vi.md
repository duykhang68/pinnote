---
title: "Chạy LLM ở edge: kiến trúc AI gần như miễn phí với Cloudflare Workers"
description: "Một kiến trúc thực dụng để đưa LLM vào sản phẩm mà không cần server thường trực: Workers AI, cache theo nội dung, rate limit và fallback có đo lường."
date: 2026-12-10
updated: 2026-12-11
tags: Cloudflare, AI, Edge, Workers
featured: true
author: AIBLOG Editorial
---

Phần lớn hướng dẫn “chạy AI trên edge” dừng ở một lời gọi API trong hàm `fetch`. Trong production, đó mới là điểm bắt đầu: một prompt lặp lại có được cache không, một người dùng bấm liên tục có bị tính phí không, model trả lời chậm thì UI xử lý thế nào, và khi provider đổi phiên bản model thì log ở đâu?

Bài này mô tả kiến trúc tôi dùng cho các tính năng AI nhỏ trong sản phẩm: **Workers AI làm provider mặc định**, một lớp cache nội dung bằng KV, rate limit theo định danh, timeout có chủ đích và fallback sang model rẻ hơn. Mục tiêu không phải “AI miễn phí tuyệt đối” — mục tiêu là **chi phí biên gần bằng 0 cho các truy vấn lặp lại**, trong khi vẫn giữ được hành vi đúng khi traffic tăng.

## Bài toán thật

Giả sử bạn có một hộp “giải thích lỗi build” trong dashboard. Người dùng dán một đoạn log, bấm **Giải thích**. Ba đặc điểm:

- Cùng một lỗi được hỏi lại rất nhiều lần trong một ngày.
- Câu trả lời có thể dài 300–800 token, không cần nhất quán từng chữ.
- Người dùng chấp nhận chờ 1–3 giây, nhưng không chấp nhận treo vô hạn.

Nếu mỗi lần bấm đều gọi model, bạn trả tiền cho sự lặp lại. Nếu cache quá thô, bạn trả về câu trả lời cũ cho một lỗi mới. Điểm cân bằng là cache theo **nội dung đã chuẩn hoá**, có TTL ngắn và có thể bypass khi người dùng yêu cầu.

## Kiến trúc bốn lớp

```text
Browser
  |  POST /api/explain  { log, locale }
  v
Worker (edge)
  |-- 1. chuẩn hoá + băm nội dung
  |-- 2. rate limit theo user/device
  |-- 3. đọc KV cache (TTL 6h)
  |         hit  -> trả ngay
  |         miss -> 4. gọi Workers AI
  v
Workers AI (streaming)
  |-- thành công -> ghi KV + trả stream
  |-- lỗi/timeout -> fallback model nhỏ hơn
```

Bốn lớp này độc lập. Bạn có thể bỏ KV nếu endpoint chỉ dùng một lần, hoặc thay Workers AI bằng provider khác mà không đổi phần còn lại.

### 1. Chuẩn hoá trước khi băm

Đừng băm nguyên văn log. Cùng một lỗi có thể khác nhau ở timestamp, đường dẫn tuyệt đối, ID request. Một hàm chuẩn hoá nhỏ sẽ tăng tỷ lệ cache hit rất nhiều:

```ts
function normalizeLog(input: string): string {
  return input
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, '<timestamp>')
    .replace(/\/Users\/[^/\s]+/g, '/Users/<user>')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '<uuid>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12_000);
}
```

Sau đó băm bằng SHA-256 và ghép với locale, model, phiên bản prompt:

```ts
const key = await crypto.subtle.digest(
  'SHA-256',
  new TextEncoder().encode(`${locale}:${model}:${normalized}`)
);
const cacheKey = `explain:${[...new Uint8Array(key)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
```

Cache key phải chứa **phiên bản prompt**. Khi bạn sửa system prompt, kết quả cũ không còn đúng; nếu không đổi key, bạn sẽ phục vụ câu trả lời của phiên bản trước mà không biết.

### 2. Rate limit theo định danh, không theo IP

IP là tín hiệu tệ: người dùng sau NAT dùng chung IP, mobile đổi IP liên tục, bot có thể xoay IP. Với người dùng đã đăng nhập, dùng `user_id`; với khách, dùng cookie thiết bị do Worker phát hành. Cloudflare có Rate Limiting binding:

```jsonc
// wrangler.jsonc
{
  "ratelimits": [
    {
      "name": "AI_EXPLAIN",
      "namespace_id": "1001",
      "simple": { "limit": 20, "period": 60 }
    }
  ]
}
```

```ts
const id = userId ? `u:${userId}` : `d:${deviceCookie}`;
const { success } = await env.AI_EXPLAIN.limit({ key: id });
if (!success) {
  return new Response(JSON.stringify({ error: 'rate_limited' }), {
    status: 429,
    headers: { 'content-type': 'application/json', 'retry-after': '60' },
  });
}
```

Rate limit phải trả `429` kèm `Retry-After`, không phải lỗi `500`. UI cần phân biệt “bạn bấm quá nhanh” với “hệ thống hỏng”.

### 3. Workers AI và streaming

Workers AI cho phép gọi model ngay trong Worker, không cần API key ngoài. Với câu trả lời dài, dùng streaming để giảm thời gian cảm nhận:

```ts
const stream = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
  messages: [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: normalized },
  ],
  stream: true,
  max_tokens: 700,
});

return new Response(stream, {
  headers: {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    'x-accel-buffering': 'no',
  },
});
```

Hai chi tiết dễ bỏ qua:

- `max_tokens` là **hợp đồng chi phí**. Không đặt, model có thể trả lời dài gấp ba lần cần thiết.
- Streaming không tương thích với cache nguyên khối. Nếu muốn cache, hoặc ghi lại toàn bộ stream vào KV sau khi xong, hoặc cache trước ở lớp trên. Với tính năng giải thích lỗi, tôi chọn **không stream khi cache hit**, và stream khi gọi model.

### 4. Timeout và fallback

Một model lớn có thể chậm hoặc lỗi tạm thời. Đừng để request treo. Dùng `AbortSignal.timeout` và fallback sang model nhỏ hơn:

```ts
async function runWithFallback(env: Env, messages: Message[]) {
  const primary = env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
    messages,
    max_tokens: 700,
  });
  try {
    return await Promise.race([
      primary,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 12_000)),
    ]);
  } catch {
    return env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages,
      max_tokens: 400,
    });
  }
}
```

Fallback phải **rẻ hơn và ngắn hơn** model chính, không phải một model đắt hơn. Nếu cả hai lỗi, trả `503` với thông điệp xin thử lại; đừng trả một câu trả lời rỗng.

## Chi phí: nhìn vào đơn vị

Đừng tính “giá mỗi triệu token” rồi so sánh với hóa đơn. Với tính năng nhỏ, chi phí thật đến từ **số lần gọi lặp lại**. Một bảng đơn giản:

| Thành phần | Khi nào tốn | Cách giảm |
|---|---|---|
| Workers requests | Mỗi request | Cache HTML/API ở edge, gộp request |
| Workers AI tokens | Mỗi lần gọi model | Chuẩn hoá + cache theo nội dung |
| KV reads | Mỗi cache lookup | Key ngắn, TTL hợp lý, tránh đọc 2 lần |
| Egress | Trả dữ liệu về client | Nén, không gửi metadata thừa |

Với một tính năng có 70% truy vấn lặp lại, cache 6 giờ thường cắt được phần lớn chi phí mà không cần hạ chất lượng model. Nhưng hãy **đo tỷ lệ cache hit** trước khi tối ưu. Nếu tỷ lệ thấp, cache chỉ thêm độ phức tạp.

## Những thứ tôi sẽ không làm lại

- **Không cache theo prompt thô.** Timestamp và ID làm key phân mảnh; tỷ lệ hit gần như bằng 0.
- **Không dùng IP làm rate limit chính.** Nó phạt nhầm người dùng và không chặn được bot tốt.
- **Không trả stream rồi cache song song bằng một promise không await.** Worker có thể bị thu hồi trước khi ghi xong; dùng `ctx.waitUntil` và chấp nhận đánh đổi.
- **Không log toàn bộ prompt người dùng.** Log key, thời gian, model, token count và lỗi; nội dung nhạy cảm nên được che hoặc bỏ.

## Checklist trước khi deploy

1. Prompt có phiên bản và nằm trong code, không phải trong database không kiểm soát.
2. Cache key chứa locale, model, phiên bản prompt và nội dung đã chuẩn hoá.
3. Rate limit theo user/device, trả `429` có `Retry-After`.
4. `max_tokens` và timeout được đặt tường minh.
5. Có fallback rẻ hơn, và fallback cũng có timeout.
6. Log có `request_id`, `model`, `latency_ms`, `cache_hit`, `token_in`, `token_out`.
7. Có một bài test gọi thật qua `wrangler dev --remote` trước khi mở traffic.

Kiến trúc này không làm AI trở nên miễn phí. Nó làm cho **phần lớn traffic lặp lại** gần như miễn phí, và giữ phần còn lại trong một ngân sách bạn kiểm soát được.
