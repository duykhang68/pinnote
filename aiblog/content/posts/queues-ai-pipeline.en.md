---
title: "Queues for AI pipelines: Cloudflare Queues, D1, and idempotency"
description: "Designing an asynchronous AI pipeline with Cloudflare Queues: retries with backoff, dead letters, idempotency keys, and measuring backlog before users complain."
date: 2026-12-02
updated: 2026-12-03
tags: Cloudflare, Queues, D1, Architecture
featured: false
author: AIBLOG Editorial
---

A synchronous AI feature is easy to build: accept a request, call a model, return the result. It is also easy to break when the model is slow, when a user uploads a 50 MB file, or when a job must run again after a provider failure. That is when you need a queue.

This is the design I use for a document-processing pipeline: **Cloudflare Queues** carries jobs, **D1** stores state, and **Workers** act as producer and consumer. The important part is not the Queue — it is **idempotency** and **observable job state**.

## When you need a queue

Not every AI task needs a queue. I use one when at least one of these is true:

- The task runs longer than an acceptable HTTP wait (roughly 10–30 seconds).
- The task has multiple independently retryable steps (parse → chunk → embed → summarize).
- The task must continue after the user closes the tab.

If it is a single 1–2 second model call, a queue adds complexity and latency. Keep it synchronous.

## State model

D1 is the source of truth. The Queue is only transport. A minimal jobs table:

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

`idempotency_key` prevents a job from being processed twice when the producer retries. It must come from **business intent**, not from the clock:

```ts
const idempotencyKey = await sha256(`${userId}:${documentId}:${contentHash}:v3`);
```

If the user clicks “process” a second time on the same document, the key is identical; the producer returns the existing job instead of creating a new one.

## Producer: write D1 first, send the Queue second

Order matters. If you send to the Queue before writing D1, the consumer can run before the row exists. If you write D1 first and the Queue send fails, you have a `queued` job with no message — you need a reconciliation step.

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

If `send` fails, the job stays `queued`. A small cron every five minutes finds jobs that have been `queued` for over ten minutes and sends them again. This is a minimal **outbox pattern** without a separate outbox table.

## Consumer: idempotent by job ID

A consumer can receive the same message multiple times. Do not assume exactly-once. Every step must check state before doing the work again:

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

`message.retry()` does not guarantee ordering and can exceed your attempt budget. The Queue has `max_retries`; after that, the message goes to a dead-letter queue if configured. Do not let jobs disappear silently: when `attempts` exceeds the threshold, mark the job `dead` and log its `job_id`.

## Backoff: do not retry immediately

Retrying immediately while the provider is rate-limiting only makes it worse. Use exponential backoff with jitter:

```ts
function backoff(attempt: number): number {
  const base = Math.min(300, 2 ** attempt * 5);
  return base + Math.floor(Math.random() * 10);
}
```

With Cloudflare Queues, `delaySeconds` can be up to 12 hours. Keep it under five minutes for an interactive pipeline; beyond that, the user is gone.

## Observability: three numbers you need

You do not need a complex dashboard. These three numbers catch most incidents:

1. **Backlog**: number of `queued` jobs and the age of the oldest one. If age keeps rising, the consumer cannot keep up.
2. **Error rate by code**: `provider_timeout`, `rate_limited`, `invalid_input`. Error codes separate transient failures from data failures.
3. **p95 processing time**: a rising trend can mean a slower model or larger chunks.

A per-minute cron writes these numbers to D1 or Analytics Engine and shows them in an internal dashboard. Do not wait for a user to report “my job never finishes”.

## Queue configuration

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

`max_batch_size` and `max_batch_timeout` trade throughput for latency. For heavy AI jobs, a small batch (5–10) is usually better because one failed job does not drag the whole batch.

## Checklist

1. `idempotency_key` comes from business intent and has a unique index.
2. Write D1 first, send the Queue second; a cron reconciles stale `queued` jobs.
3. The consumer checks state before repeating work.
4. Retry only transient errors; mark data errors `failed` and ack.
5. A dead-letter queue exists, and logs include `job_id`.
6. Backlog, errors by code, and p95 are measured with alerts.
7. `done` jobs never run again on duplicate messages.

A queue does not make an AI pipeline correct. It makes **failures recoverable**. Idempotency and clear state are what keep the system from breaking itself.
