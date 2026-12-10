---
title: "Running LLMs at the edge: a near-zero-cost AI architecture with Cloudflare Workers"
description: "A practical architecture for shipping LLM features without an always-on server: Workers AI, content-addressed caching, rate limiting, and a measured fallback path."
date: 2026-12-10
updated: 2026-12-11
tags: Cloudflare, AI, Edge, Workers
featured: true
author: AIBLOG Editorial
---

Most “run AI at the edge” tutorials stop at an API call inside a `fetch` handler. In production, that is where the work starts: does a repeated prompt hit a cache, does a user hammering the button create charges, how does the UI behave when the model is slow, and where do you look when the provider changes a model version?

This article describes the architecture I use for small AI features inside a product: **Workers AI as the default provider**, a content cache backed by KV, identity-based rate limiting, deliberate timeouts, and a fallback to a cheaper model. The goal is not “absolutely free AI” — it is **near-zero marginal cost for repeated queries** while keeping behavior correct as traffic grows.

## The real problem

Imagine an “explain this build error” box in a dashboard. A user pastes a log and clicks **Explain**. Three properties matter:

- The same error is asked again many times in a day.
- The answer can be 300–800 tokens and does not need to be word-for-word identical.
- Users will wait 1–3 seconds, but they will not accept an infinite spinner.

If every click calls the model, you pay for repetition. If the cache is too coarse, you return an old answer for a new error. The balance is a cache keyed by **normalized content**, with a short TTL and an explicit bypass when the user asks for a fresh answer.

## A four-layer architecture

```text
Browser
  |  POST /api/explain  { log, locale }
  v
Worker (edge)
  |-- 1. normalize + hash content
  |-- 2. rate limit by user/device
  |-- 3. read KV cache (6h TTL)
  |         hit  -> return immediately
  |         miss -> 4. call Workers AI
  v
Workers AI (streaming)
  |-- success -> write KV + return stream
  |-- error/timeout -> fallback to a smaller model
```

The four layers are independent. You can drop KV if the endpoint is one-shot, or replace Workers AI with another provider without changing the rest.

### 1. Normalize before hashing

Do not hash the raw log. The same error can differ by timestamp, absolute path, and request ID. A small normalization function increases the cache hit rate dramatically:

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

Then hash with SHA-256 and mix in the locale, model, and prompt version:

```ts
const key = await crypto.subtle.digest(
  'SHA-256',
  new TextEncoder().encode(`${locale}:${model}:${normalized}`)
);
const cacheKey = `explain:${[...new Uint8Array(key)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
```

The cache key must include the **prompt version**. When you edit the system prompt, old answers are no longer correct; without changing the key, you will serve answers from the previous version and never know.

### 2. Rate limit by identity, not IP

IP is a poor signal: users behind NAT share one, mobile devices change IP constantly, and bots rotate addresses. For signed-in users, use `user_id`; for guests, use a device cookie issued by the Worker. Cloudflare has a Rate Limiting binding:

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

A rate limit must return `429` with `Retry-After`, not a `500`. The UI needs to distinguish “you clicked too fast” from “the system is broken”.

### 3. Workers AI and streaming

Workers AI lets you call a model directly from a Worker without an external API key. For long answers, stream to reduce perceived latency:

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

Two details are easy to miss:

- `max_tokens` is a **cost contract**. Without it, the model may answer three times longer than necessary.
- Streaming does not combine with whole-response caching. If you want a cache, either write the complete stream to KV after it finishes, or cache at a higher layer. For an error-explanation feature, I **do not stream on a cache hit** and stream when calling the model.

### 4. Timeout and fallback

A large model can be slow or fail temporarily. Never leave a request hanging. Use `AbortSignal.timeout` and fall back to a smaller model:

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

The fallback must be **cheaper and shorter** than the primary model, not a more expensive one. If both fail, return `503` with a retry message; do not return an empty answer.

## Cost: look at the unit

Do not compare “price per million tokens” to an invoice. For a small feature, the real cost comes from **repeated calls**. A simple table:

| Component | What costs money | How to reduce it |
|---|---|---|
| Workers requests | Every request | Cache HTML/API at the edge, batch requests |
| Workers AI tokens | Every model call | Normalize + content cache |
| KV reads | Every cache lookup | Short keys, sensible TTL, avoid double reads |
| Egress | Sending data to the client | Compress, drop unnecessary metadata |

For a feature where 70% of queries repeat, a 6-hour cache usually removes most of the cost without downgrading the model. But **measure the hit rate** before optimizing. If it is low, the cache only adds complexity.

## Things I would not do again

- **Do not cache by raw prompt.** Timestamps and IDs fragment the key; the hit rate is effectively zero.
- **Do not use IP as the primary rate-limit key.** It punishes real users and does not stop good bots.
- **Do not stream and cache in parallel with an un-awaited promise.** The Worker can be evicted before the write finishes; use `ctx.waitUntil` and accept the trade-off.
- **Do not log full user prompts.** Log the key, timing, model, token count, and errors; redact or omit sensitive content.

## Pre-deploy checklist

1. The prompt is versioned and lives in code, not an uncontrolled database row.
2. The cache key contains locale, model, prompt version, and normalized content.
3. Rate limits are keyed by user/device and return `429` with `Retry-After`.
4. `max_tokens` and timeouts are explicit.
5. There is a cheaper fallback, and the fallback also has a timeout.
6. Logs include `request_id`, `model`, `latency_ms`, `cache_hit`, `token_in`, `token_out`.
7. A real request is tested through `wrangler dev --remote` before opening traffic.

This architecture does not make AI free. It makes **the repeated majority** nearly free and keeps the rest inside a budget you can control.
