---
title: "Prompts as contracts: 5 patterns that keep AI honest"
description: "Five prompt structures that turn vague requests into verifiable contracts: schema, boundary examples, the right to refuse, error formats, and automated evals."
date: 2026-12-05
updated: 2026-12-06
tags: Prompt Engineering, AI, LLM
featured: false
author: AIBLOG Editorial
---

The worst prompt is not a short one. It is a prompt that **cannot fail** — no output format, no boundary examples, no permission to refuse. When you wire it into a product, you get unparseable JSON, confident wrong answers, or a retry loop that burns tokens.

My approach is to treat the prompt as a **contract**: inputs, outputs, validity conditions, and error reporting. These are the five patterns I reuse, with the reasoning and the validation code.

## 1. Schema contract first, prose second

Do not describe the format in words. Provide the real schema and state what happens when it does not match:

```text
You extract data from order emails.

Return ONLY a JSON object matching this schema:
{
  "order_id": string | null,
  "customer": { "name": string, "email": string | null },
  "items": [{ "sku": string, "quantity": integer }],
  "confidence": number  // 0..1
}

Rules:
- Do not add fields outside the schema.
- If order_id is missing, use null; do not invent one.
- If the email is invalid, use null.
- If extraction is impossible, return {"error":"unparseable"}.
```

Then validate in code, not by eye:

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

If validation fails, retry **once** with the specific error. Infinite retries only increase cost and hide schema bugs.

## 2. Boundary examples matter more than pretty ones

Three “happy path” few-shot examples teach the model what it already knows. Valuable examples are **edge cases**: missing fields, contradictions, mixed languages, different units.

```text
Example 1 — complete data:
Input: "Order A-1042 for Linh, 2x SKU-9"
Output: {"order_id":"A-1042","customer":{"name":"Linh","email":null},"items":[{"sku":"SKU-9","quantity":2}],"confidence":0.92}

Example 2 — missing order ID:
Input: "Mai wants one bag of coffee"
Output: {"order_id":null,"customer":{"name":"Mai","email":null},"items":[],"confidence":0.35}

Example 3 — conflicting quantity:
Input: "3 boxes but the customer wrote 2"
Output: {"order_id":null,"customer":{"name":"","email":null},"items":[],"confidence":0.1,"error":"conflicting_quantity"}
```

Examples 2 and 3 teach the model that **low confidence and explicit errors** are valid outputs. With only example 1, it will always return confidence 0.9 and invent an `order_id`.

## 3. Give the model permission to refuse

In RAG or a document assistant, the correct answer is often “I don't know”. Write that into the contract:

```text
You answer questions using CONTEXT.
- If CONTEXT does not contain the answer, return exactly: "I could not find this in the documents."
- Do not use knowledge outside CONTEXT.
- Do not guess names, numbers, or dates.
- If the question is ambiguous, ask one short clarifying question; do not choose an interpretation yourself.
```

This sounds obvious, but without a **fixed refusal string**, the model will invent a plausible answer. A fixed refusal also lets you count the “not found” rate in logs — a retrieval quality signal.

## 4. Treat errors as part of the API

Do not let errors become free-form strings. Define error codes:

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
If you cannot complete the task, return an error object:
{"error": "<snake_case>", "field": "<json.path or null>", "retryable": true|false, "hint": "<one sentence>"}
Valid codes: missing_required_field, invalid_enum, conflicting_values, unsupported_language, unparseable.
Do not return both a result and an error in the same object.
```

The UI can show `hint`, the backend can decide whether to retry based on `retryable`, and logs can group by `error`. A good error schema turns hallucination into operational data.

## 5. Eval before changing the prompt

Every prompt edit runs the same eval set. At minimum:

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
    input: 'Mai wants one bag of coffee',
    expect: (out) => isExtraction(out) && out.order_id === null && out.confidence < 0.5,
    tags: ['missing-id'],
  },
  {
    input: '3 boxes but the customer wrote 2',
    expect: (out) => isExtraction(out) && out.error === 'conflicting_quantity',
    tags: ['conflict'],
  },
];
```

Run 20–50 cases and store results per prompt version. Do not compare by the feeling that “the new one seems better”. The prompt version must be in the cache key and in the logs, as the previous article explained.

## Pattern selection by situation

| Situation | Pattern to use | Symptom when missing |
|---|---|---|
| Data extraction | Schema + validation + error object | JSON parse errors, extra fields |
| Document Q&A | Context-only + refusal + citation | Answers outside the documents |
| Classification | Closed enum + confidence + “other” | Model invents new labels |
| Summarization | Length + audience + prohibitions | Summary longer than the source |
| Code generation | Language + version + test case | Code runs but uses the wrong API |

## Three mistakes I have made

- **Saying “Be concise” without a limit.** The model chooses its own definition of concise; set `max_words` or `max_tokens`.
- **Retrying a validation failure without changing the prompt.** The same input and prompt can reproduce the same error. Retry only helps when you add specific error information.
- **Evaluating with a single case.** One pretty case does not prove the prompt works on real data.

A good prompt is not a long prompt. It is a prompt with **written boundary conditions**, a **testable output**, and an **eval suite you can rerun** after every change.
