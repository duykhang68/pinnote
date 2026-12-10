---
title: "Minimal RAG: Vectorize + D1 + Workers in one afternoon"
description: "The smallest verifiable RAG pipeline: chunk documents, embed vectors, run hybrid retrieval, and return cited answers — no dedicated vector database required."
date: 2026-12-08
updated: 2026-12-09
tags: RAG, Vectorize, D1, AI
featured: false
author: AIBLOG Editorial
---

RAG (Retrieval-Augmented Generation) often turns into an infrastructure project: a vector database, a message queue, an embedding service, a re-ranker, and an evaluation framework. For a corpus of a few thousand passages, most of that is unnecessary.

This is the pipeline I use for an internal document assistant: **Vectorize** for semantic search, **D1** for metadata and source text, and **Workers** to join both and call an LLM. Everything runs in one Worker with no always-on server.

## When RAG is the right choice

RAG helps when the answer lives in your documents, changes often, and you need citations. It does not fix a model that cannot reason, and it does not replace a good search engine.

Three questions before starting:

1. **How big is the corpus?** Below roughly 10,000 passages, brute force in D1 may be enough. Above that, a vector index starts to matter.
2. **Do answers need citations?** If yes, every passage must carry `source_url`, `title`, and `updated_at` through the pipeline.
3. **Can you evaluate it?** Without 20–50 question/answer pairs, you will not know which change made the system better.

## Data model

The simplest version is two D1 tables:

```sql
create table documents (
  id text primary key,
  source_url text not null,
  title text not null,
  updated_at text not null
);

create table chunks (
  id text primary key,
  document_id text not null references documents(id),
  ordinal integer not null,
  content text not null,
  token_count integer not null,
  vector_id text not null
);

create index chunks_document_idx on chunks(document_id);
```

`vector_id` is the ID stored in Vectorize. Do not store vectors in D1: D1 is not a vector store, and scanning cosine similarity in SQL will be much slower than a dedicated index once the corpus grows.

## Chunking: smaller than you think

A common mistake is fixed-size character splitting. Code blocks, tables, and headings get cut in half. I split by **semantic sections** first, then enforce a token limit:

```ts
type Chunk = { id: string; ordinal: number; content: string; tokens: number };

function chunkMarkdown(markdown: string, maxTokens = 420, overlap = 60): Chunk[] {
  const sections = markdown.split(/\n(?=##\s)/);
  const chunks: Chunk[] = [];
  for (const section of sections) {
    const paragraphs = section.split(/\n{2,}/);
    let buffer: string[] = [];
    let tokens = 0;
    for (const paragraph of paragraphs) {
      const estimate = Math.ceil(paragraph.length / 4);
      if (tokens + estimate > maxTokens && buffer.length) {
        chunks.push({ id: crypto.randomUUID(), ordinal: chunks.length, content: buffer.join('\n\n'), tokens });
        const tail = buffer.slice(-1).join('\n\n').slice(-overlap * 4);
        buffer = tail ? [tail] : [];
        tokens = Math.ceil(tail.length / 4);
      }
      buffer.push(paragraph);
      tokens += estimate;
    }
    if (buffer.length) {
      chunks.push({ id: crypto.randomUUID(), ordinal: chunks.length, content: buffer.join('\n\n'), tokens });
    }
  }
  return chunks;
}
```

The `maxTokens` number depends on the embedding model. With a 512-token model, do not send a 900-token passage and hope it “understands” the rest. Overlap helps preserve context at boundaries, but too much overlap increases vector count and retrieval cost.

## Embed and index

A Worker receives a batch of chunks, calls Workers AI for embeddings, then writes to Vectorize and D1. These two operations are not atomic; you need a convention for safe retries:

```ts
async function embedAndStore(env: Env, documentId: string, chunks: Chunk[]) {
  const embeddings = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
    text: chunks.map((chunk) => chunk.content),
  });

  const vectors = chunks.map((chunk, index) => ({
    id: chunk.id,
    values: embeddings.data[index],
    metadata: { documentId, ordinal: chunk.ordinal },
  }));

  await env.VECTORIZE.upsert(vectors);

  const statements = chunks.map((chunk) =>
    env.DB.prepare(
      'insert into chunks (id, document_id, ordinal, content, token_count, vector_id) values (?, ?, ?, ?, ?, ?)'
    ).bind(chunk.id, documentId, chunk.ordinal, chunk.content, chunk.tokens, chunk.id)
  );
  await env.DB.batch(statements);
}
```

If `upsert` succeeds but D1 fails, a retry overwrites the vector with the same ID — idempotent. If D1 succeeds but Vectorize fails, the chunk has no vector; a periodic reconciliation job finds `vector_id` values that do not exist in Vectorize. Do not pretend two distributed systems can write atomically without a distributed transaction.

## Hybrid retrieval: vector + keyword

Vector search is good at semantics and bad at error codes, function names, and version numbers. For technical docs, I always add a keyword branch:

```ts
async function retrieve(env: Env, question: string, topK = 8) {
  const query = await env.AI.run('@cf/baai/bge-base-en-v1.5', { text: [question] });
  const semantic = await env.VECTORIZE.query(query.data[0], {
    topK,
    returnMetadata: 'all',
  });

  const terms = question
    .toLowerCase()
    .split(/\W+/)
    .filter((term) => term.length >= 4)
    .slice(0, 8);

  const keyword = terms.length
    ? await env.DB.prepare(
        `select id, content from chunks where ${terms.map(() => 'lower(content) like ?').join(' or ')} limit ?`
      ).bind(...terms.map((term) => `%${term}%`), topK).all()
    : { results: [] };

  return mergeAndRank(semantic.matches, keyword.results ?? []);
}
```

`mergeAndRank` can be reciprocal rank fusion: add `1 / (k + rank)` across both lists. You do not need a learned re-ranker for eight results.

## Answers with citations

The prompt must force the model to use only the supplied context and return the IDs it used:

```text
You are an internal document retrieval assistant.
Answer only from the CONTEXT below. If CONTEXT is insufficient, say "I could not find this in the documents."
Every claim must include [chunk:<id>].
Answer in the language of the question.
```

After the model responds, verify that every `[chunk:<id>]` exists in the retrieved set. If the model invents an ID, replace it with “unknown source” or refuse to answer. This is the cheapest and most effective guard against hallucinated citations.

## Evaluation: 20 questions is enough to start

Create an `eval.jsonl` file with pairs:

```json
{"question":"How do I rotate an API key?","expected":"docs/security/api-keys.md","must_include":["rotate","revoke"]}
```

Run the pipeline and measure three metrics:

| Metric | How to measure | Initial target |
|---|---|---|
| Recall@8 | Is the correct document in the top 8? | > 0.8 |
| Citation validity | Is every cited ID present in context? | 1.0 |
| Answer grounded | Does the answer contain anything outside context? | Manual review of 20 samples |

If recall is low, fix chunking before changing models. If citations are wrong, fix the prompt and the validation layer before adding a re-ranker. If answers are still poor, the problem may not be RAG at all — the source document may be outdated.

## The most expensive traps

- **Character splitting breaks code blocks.** Use a Markdown parser, or at least split on headings.
- **No document versioning.** When a document changes, old chunks remain in the index. Delete by `document_id` before upserting again.
- **Estimating Vietnamese tokens with `length / 4`.** That estimate is off; use a real tokenizer when cost matters.
- **Top-k too large.** Thirty passages make the prompt long, raise cost, and reduce quality. Start with 6–8.
- **No fallback when Vectorize fails.** Return keyword search instead of a 500.

Good RAG is not a complicated pipeline. It is a **measurable** pipeline with verifiable citations, where each layer can be fixed without rebuilding the whole thing.
