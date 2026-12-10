---
title: "Hàng đợi cho pipeline AI: Cloudflare Queues, D1 và idempotency"
description: "Thiết kế pipeline AI bất đồng bộ bằng Cloudflare Queues: retry có backoff, dead-letter, idempotency key và cách đo backlog trước khi người dùng phàn nàn."
date: 2026-12-02
updated: 2026-12-03
tags: Cloudflare, Queues, D1, Architecture
featured: false
author: AIBLOG Editorial
---

Một tính năng AI đồng bộ rất dễ viết: nhận request, gọi model, trả kết quả. Nó cũng rất dễ sập khi model chậm, khi người dùng tải file 50 MB, hoặc khi một job cần chạy lại sau khi provider lỗi. Lúc đó bạn cần một hàng đợi.

Bài này là thiết kế tôi dùng cho pipeline xử lý tài liệu: **Cloudflare Queues** nhận job, **D1** lưu trạng thái, **Workers** làm producer/consumer. Điểm quan trọng nhất không phải Queue — mà là **idempotency** và **trạng thái job nhìn thấy được**.

## Khi nào cần queue

Không phải mọi tác vụ AI đều cần queue. Tôi dùng queue khi có ít nhất một trong ba điều kiện:

- Tác vụ chạy lâu hơn ngưỡng chấp nhận của HTTP (khoảng 10–30 giây).
- Tác vụ gồm nhiều bước có thể retry riêng (parse → chunk → embed → summarize).
- Tác vụ cần chạy nền sau khi người dùng đóng tab.

Nếu chỉ là một lời gọi model 1–2 giây, queue thêm độ phức tạp và latency. Hãy giữ nó đồng bộ.

## Mô hình trạng thái

D1 là nguồn sự thật. Queue chỉ là phương tiện vận chuyển. Một bảng job tối giản:

```sql
create table jobs (
  id text primary key,
  idempotency_key text not null unique,
  kind text not null,
  status text not null check (status in ('queued','running','done','failed','dead')),
  attempts integer not null default 0,
  payload_json text not null,
  result_json text,
  error_code text,
  created_at text not null,
  updated_at text not null
);

create index jobs_status_idx on jobs(status, updated_at);
```

`idempotency_key` là thứ ngăn một job bị xử lý hai lần khi producer retry. Nó phải được tạo từ **ý định nghiệp vụ**, không phải từ thời điểm:

```ts
const idempotencyKey = await sha256(`${userId}:${documentId}:${contentHash}:v3`);
```

Nếu người dùng bấm “xử lý” lần hai với cùng tài liệu, key giống nhau; producer trả về job cũ thay vì tạo job mới.

## Producer: ghi D1 trước, gửi Queue sau

Thứ tự này quan trọng. Nếu gửi Queue trước rồi mới ghi D1, consumer có thể chạy trước khi bản ghi tồn tại. Nếu ghi D1 trước rồi gửi Queue lỗi, bạn có job `queued` nhưng không có message — cần một bước đối soát.

```ts
async function enqueue(env: Env, input: EnqueueInput) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const idempotencyKey = await sha256(input.keyMaterial);

  const existing = await env.DB.prepare(
    'select id, status from jobs where idempotency_key = ?'
  ).bind(idempotencyKey).first<{ id: string; status: string }>();

  if (existing) return { id: existing.id, status: existing.status, deduplicated: true };

  await env.DB.prepare(
    `insert into jobs (id, idempotency_key, kind, status, attempts, payload_json, created_at, updated_at)
     values (?, ?, ?, 'queued', 0, ?, ?, ?)`
  ).bind(id, idempotencyKey, input.kind, JSON.stringify(input.payload), now, now).run();

  await env.JOBS.send({ jobId: id, kind: input.kind });
  return { id, status: 'queued', deduplicated: false };
}
```

Nếu `send` lỗi, job vẫn ở `queued`. Một cron nhỏ mỗi 5 phút tìm job `queued` quá 10 phút và gửi lại. Đây là **outbox pattern** phiên bản tối giản, không cần một bảng outbox riêng.

## Consumer: idempotent theo job ID

Consumer có thể nhận cùng một message nhiều lần. Đừng giả định exactly-once. Mỗi bước phải kiểm tra trạng thái trước khi làm lại:

```ts
export default {
  async queue(batch: MessageBatch<JobMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      const job = await env.DB.prepare('select * from jobs where id = ?')
        .bind(message.body.jobId)
        .first<JobRow>();

      if (!job) {
        message.ack();
        continue;
      }
      if (job.status === 'done' || job.status === 'dead') {
        message.ack();
        continue;
      }

      await env.DB.prepare(
        "update jobs set status = 'running', attempts = attempts + 1, updated_at = ? where id = ?"
      ).bind(new Date().toISOString(), job.id).run();

      try {
        const result = await runPipeline(env, job);
        await env.DB.prepare(
          "update jobs set status = 'done', result_json = ?, updated_at = ? where id = ?"
        ).bind(JSON.stringify(result), new Date().toISOString(), job.id).run();
        message.ack();
      } catch (error) {
        const code = classifyError(error);
        const retryable = code === 'provider_timeout' || code === 'rate_limited';
        await env.DB.prepare(
          "update jobs set status = ?, error_code = ?, updated_at = ? where id = ?"
        ).bind(retryable ? 'queued' : 'failed', code, new Date().toISOString(), job.id).run();
        if (retryable) message.retry({ delaySeconds: backoff(job.attempts) });
        else message.ack();
      }
    }
  },
};
```

`message.retry()` không đảm bảo thứ tự và có thể vượt quá số lần thử. Queue có `max_retries`; sau đó message vào dead-letter queue nếu bạn cấu hình. Đừng để job rơi vào im lặng: khi `attempts` vượt ngưỡng, đánh dấu `dead` và ghi log có `job_id`.

## Backoff: đừng retry ngay

Retry ngay lập tức khi provider đang rate-limit chỉ làm tình hình tệ hơn. Dùng exponential backoff có jitter:

```ts
function backoff(attempt: number): number {
  const base = Math.min(300, 2 ** attempt * 5);
  return base + Math.floor(Math.random() * 10);
}
```

Với Cloudflare Queues, `delaySeconds` tối đa là 12 giờ. Giữ dưới 5 phút cho pipeline tương tác; dài hơn thì người dùng đã bỏ đi.

## Quan sát: ba con số cần có

Bạn không cần một dashboard phức tạp. Ba con số dưới đây bắt được hầu hết sự cố:

1. **Backlog**: số job `queued` và tuổi của job cũ nhất. Nếu tuổi tăng đều, consumer không theo kịp.
2. **Tỷ lệ lỗi theo mã**: `provider_timeout`, `rate_limited`, `invalid_input`. Mã lỗi giúp phân biệt lỗi tạm thời và lỗi dữ liệu.
3. **Thời gian xử lý p95**: tăng dần có thể do model chậm hơn hoặc chunk lớn hơn.

Một cron mỗi phút ghi ba con số vào D1 hoặc Analytics Engine; hiển thị trong dashboard nội bộ. Đừng chờ người dùng báo “job của tôi mãi không xong”.

## Cấu hình Queue

```jsonc
// wrangler.jsonc
{
  "queues": {
    "producers": [{ "binding": "JOBS", "queue": "aiblog-jobs" }],
    "consumers": [
      {
        "queue": "aiblog-jobs",
        "max_batch_size": 10,
        "max_batch_timeout": 5,
        "max_retries": 5,
        "dead_letter_queue": "aiblog-jobs-dlq"
      }
    ]
  }
}
```

`max_batch_size` và `max_batch_timeout` là đánh đổi giữa throughput và latency. Với job AI nặng, batch nhỏ (5–10) thường tốt hơn batch lớn vì một job lỗi không kéo cả batch.

## Checklist

1. `idempotency_key` đến từ nghiệp vụ, có unique index.
2. Ghi D1 trước, gửi Queue sau; có cron đối soát job `queued` quá hạn.
3. Consumer kiểm tra trạng thái trước khi chạy lại.
4. Retry chỉ cho lỗi tạm thời; lỗi dữ liệu đánh dấu `failed` và ack.
5. Có dead-letter queue và log `job_id`.
6. Backlog, lỗi theo mã, p95 được đo và có cảnh báo.
7. Job `done` không bị chạy lại khi message trùng.

Queue không làm pipeline AI đúng. Nó chỉ làm cho **sai sót có thể phục hồi**. Idempotency và trạng thái rõ ràng mới là phần giữ cho hệ thống không tự phá mình.
