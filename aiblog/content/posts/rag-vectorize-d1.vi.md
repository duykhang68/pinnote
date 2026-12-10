---
title: "RAG tối giản: Vectorize + D1 + Workers trong một buổi chiều"
description: "Pipeline RAG nhỏ nhất có thể kiểm chứng: cắt tài liệu, nhúng vector, truy hồi lai và trả về câu trả lời có trích dẫn — không cần vector database riêng."
date: 2026-12-08
updated: 2026-12-09
tags: RAG, Vectorize, D1, AI
featured: false
author: AIBLOG Editorial
---

RAG (Retrieval-Augmented Generation) thường bị biến thành một dự án hạ tầng: vector database, message queue, embedding service, re-ranker, evaluation framework. Với một corpus vài nghìn đoạn văn, phần lớn trong số đó là chưa cần thiết.

Bài này là pipeline tôi dùng cho một trợ lý tra cứu tài liệu nội bộ: **Vectorize** để tìm theo ngữ nghĩa, **D1** để giữ metadata và nội dung gốc, **Workers** để ghép hai nguồn và gọi LLM. Toàn bộ chạy trong một Worker, không có server thường trực.

## Khi nào RAG là lựa chọn đúng

RAG hữu ích khi câu trả lời nằm trong tài liệu của bạn, thay đổi thường xuyên, và bạn cần trích dẫn nguồn. Nó không sửa được một mô hình không biết suy luận, và nó không thay thế một search engine tốt.

Ba câu hỏi trước khi bắt đầu:

1. **Corpus có bao nhiêu?** Dưới khoảng 10.000 đoạn, brute-force trong D1 có thể đủ. Trên mức đó, vector index bắt đầu có ý nghĩa.
2. **Câu hỏi có cần trích dẫn?** Nếu có, mỗi đoạn phải giữ `source_url`, `title`, `updated_at` xuyên suốt pipeline.
3. **Bạn có thể đánh giá không?** Nếu không có 20–50 cặp câu hỏi/đáp án mẫu, bạn sẽ không biết thay đổi nào làm hệ thống tốt hơn.

## Mô hình dữ liệu

Tối giản nhất là hai bảng D1:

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

`vector_id` là ID lưu trong Vectorize. Không lưu vector trong D1: D1 không phải vector store, và việc quét cosine bằng SQL sẽ chậm hơn nhiều so với một index chuyên dụng khi corpus lớn.

## Cắt tài liệu: nhỏ hơn bạn nghĩ

Một lỗi phổ biến là cắt theo ký tự cố định. Code block, bảng và tiêu đề sẽ bị chặt giữa chừng. Tôi cắt theo **đoạn có ngữ nghĩa** trước, rồi giới hạn token:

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

Con số `maxTokens` phụ thuộc model embedding. Với model 512 token, đừng gửi đoạn 900 token rồi hy vọng nó “hiểu” phần còn lại. Overlap giúp câu trả lời không bị mất ngữ cảnh ở ranh giới, nhưng overlap quá lớn làm tăng số vector và chi phí truy hồi.

## Nhúng vector và lưu index

Worker nhận một batch chunk, gọi Workers AI để tạo embedding, rồi ghi Vectorize và D1. Hai thao tác này không nguyên tử; cần một quy ước để retry an toàn:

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

Nếu `upsert` thành công nhưng D1 lỗi, retry sẽ ghi đè vector cùng ID — idempotent. Nếu D1 thành công nhưng Vectorize lỗi, chunk không có vector; một job đối soát định kỳ sẽ tìm các `vector_id` không tồn tại trong Vectorize. Đừng giả vờ rằng hai hệ thống phân tán có thể ghi nguyên tử nếu không có giao dịch phân tán.

## Truy hồi lai: vector + keyword

Vector search giỏi ngữ nghĩa, kém mã lỗi, tên hàm, số phiên bản. Với tài liệu kỹ thuật, tôi luôn thêm một nhánh keyword:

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

`mergeAndRank` có thể đơn giản là reciprocal rank fusion: cộng `1 / (k + rank)` cho mỗi danh sách. Không cần một re-ranker học máy cho 8 kết quả.

## Trả lời có trích dẫn

Prompt phải buộc model chỉ dùng ngữ cảnh được cung cấp và trả về ID đoạn đã dùng:

```text
Bạn là trợ lý tra cứu tài liệu nội bộ.
Chỉ trả lời từ CONTEXT bên dưới. Nếu CONTEXT không đủ, nói "Tôi không tìm thấy trong tài liệu."
Mỗi khẳng định phải kèm [chunk:<id>].
Trả lời bằng ngôn ngữ của câu hỏi.
```

Sau khi model trả lời, kiểm tra mọi `[chunk:<id>]` có tồn tại trong tập truy hồi. Nếu model bịa ID, thay bằng “nguồn không xác định” hoặc từ chối trả lời. Đây là lớp kiểm tra rẻ nhất và hiệu quả nhất chống hallucination citation.

## Đánh giá: 20 câu hỏi là đủ để bắt đầu

Tạo một file `eval.jsonl` với các cặp:

```json
{"question":"Làm sao để rotate API key?","expected":"docs/security/api-keys.md","must_include":["rotate","revoke"]}
```

Chạy pipeline, đo hai chỉ số:

| Chỉ số | Cách đo | Mục tiêu ban đầu |
|---|---|---|
| Recall@8 | Tài liệu đúng có trong 8 kết quả? | > 0.8 |
| Citation validity | Mọi ID trích dẫn có trong context? | 1.0 |
| Answer grounded | Câu trả lời có nội dung ngoài context? | Đánh giá tay 20 mẫu |

Nếu recall thấp, sửa chunking trước khi đổi model. Nếu citation sai, sửa prompt và lớp kiểm tra trước khi thêm re-ranker. Nếu câu trả lời vẫn kém, có thể vấn đề không phải RAG mà là tài liệu nguồn đã lỗi thời.

## Những cạm bẫy tốn thời gian nhất

- **Cắt theo ký tự làm vỡ code block.** Dùng parser Markdown hoặc ít nhất cắt theo heading.
- **Không lưu phiên bản tài liệu.** Khi tài liệu đổi, chunk cũ vẫn nằm trong index. Cần xoá theo `document_id` trước khi upsert lại.
- **Đếm token bằng `length / 4` cho tiếng Việt.** Ước lượng này lệch; hãy dùng tokenizer thật nếu chi phí quan trọng.
- **Top-k quá lớn.** 30 đoạn làm prompt dài, tăng chi phí và giảm chất lượng. Bắt đầu với 6–8.
- **Không có fallback khi Vectorize lỗi.** Trả về keyword search thay vì 500.

RAG tốt không phải là một pipeline phức tạp. Nó là một pipeline **đo được**, có trích dẫn kiểm chứng được, và có thể sửa từng lớp mà không đập đi làm lại.
