# Evaluation, Testing & Troubleshooting

---

## 1. Retrieval Benchmark (`npm run eval:rag`)

Implemented in [`scripts/evalRag.ts`](../../scripts/evalRag.ts) using the golden question set at [`tests/eval/rag_golden.jsonl`](../../tests/eval/rag_golden.jsonl) (25 real BGS questions covering Reputation vs. Influence, Wars vs. Elections, exploration during conflicts, bounty caps, Expansion, Retreat, states, black markets, and CZ tiers).

Run it right after ingesting documents (on your MacBook or server):

```bash
npm run eval:rag
# or pass a custom eval set:
npx ts-node scripts/evalRag.ts ./path/to/custom_eval.jsonl
```

It prints a side-by-side comparison table across four modes:
- `Vector-Only`
- `BM25-Only`
- `Hybrid (RRF)`
- `Hybrid + <active reranker>`

| Metric | Meaning |
| :--- | :--- |
| **Hit@3 / Hit@5** | Fraction of questions where a chunk containing expected keywords appeared in the top 3 or top 5. |
| **MRR** | Mean Reciprocal Rank ($\frac{1}{N}\sum \frac{1}{\text{rank}_i}$) — rewards putting the right chunk at **#1**. |
| **p50 / p95 (ms)** | Median and 95th-percentile retrieval latency. |

Whenever you add new guides (Powerplay 2.0, Colonization, AX, Mining), append 5–10 real squadron questions to `tests/eval/rag_golden.jsonl` in the format:

```json
{"question":"How does Powerplay 2.0 merit decay work?","expectKeywords":["powerplay","merit"],"topic":"powerplay"}
```

### Latest Verified Results (`365` Clean Chunks, `dengcao/Qwen3-Embedding-0.6B:Q8_0`)

After filtering out 85 PDF TOC/watermark noise chunks (`450 → 365` chunks; `data/lancedb` `2.4 MB` + `data/kb_assets` `4.7 MB`):

| Mode | Hit@3 | Hit@5 | MRR | p50 (ms) | p95 (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `Vector-Only` | `92.0%` | `96.0%` | `0.837` | `32` | `35` |
| `BM25-Only` | `100.0%` | `100.0%` | `1.000` | `4` | `6` |
| **`Hybrid (RRF)`** | **`100.0%`** | **`100.0%`** | **`0.940`** | **`9`** | **`16`** |

---

## 2. Automated Unit & Integration Tests

| Test File | What It Verifies |
| :--- | :--- |
| [`tests/aiIngest.test.ts`](../../tests/aiIngest.test.ts) | Structured normalization, HTML stripping, heading detection, section-safe chunking with contextual headers, docId derivation, SHA-256 hashing. |
| [`tests/aiQueryProcessor.test.ts`](../../tests/aiQueryProcessor.test.ts) | ED acronym expansion, deterministic intent routing (incl. `"Python"` ship vs. script), `<think>` stripping, citation formatting, BGE/Nomic prefixes, multi-part query decomposition. |
| [`tests/aiReranker.test.ts`](../../tests/aiReranker.test.ts) | Sigmoid normalization, `NoopReranker` ordering & `topK`, score gating, bounded version/priority/recency multiplier. |
| [`tests/aiConcurrency.test.ts`](../../tests/aiConcurrency.test.ts) | Serial FIFO queue, max queue depth rejection, per-user cooldown, TTL expiration & eviction. |
| [`tests/aiGemini.test.ts`](../../tests/aiGemini.test.ts) | Missing key guard, HTTP `429` circuit breaker cooldown (`Retry-After` aware), `x-goog-api-key` header hygiene, response parsing. |

Commands:

```bash
npm run typecheck          # Type-check app + tests
npm run build              # Compile TypeScript build
bash run-tests.sh          # Full suite (20 suites / 141 tests, temp SQLite DB)
npm run test:unit          # Unit tests only
bash -n scripts/pushKb.sh && python3 -m py_compile scripts/pdfToMarkdownVlm.py
```

---

## 3. Quick Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `Embedding dimension mismatch!` warning | `OLLAMA_EMBED_MODEL` on the server differs from the model used during ingest. | Match `OLLAMA_EMBED_MODEL` on both machines, or re-run `scripts/ingestPdf.ts --rebuild-index`. |
| `Legacy table schema detected` warning | `data/lancedb/` was created before the flat schema + FTS upgrade. | Re-ingest once with `--rebuild-index` and push via `scripts/pushKb.sh`. |
| Footer always shows `Local AI` instead of `Gemini` | `GEMINI_API_KEY` unset, invalid, or in `429` / `5xx` cooldown. | Check `.env` and server logs for `[Gemini] Circuit breaker open...`. |
| `Ollama is not running` | Local Ollama stopped (and Gemini unavailable or embedding needed). | `sudo systemctl start ollama && ollama list`. |
| Slow local fallback answers | Large model or thinking mode enabled on CPU. | Confirm `OLLAMA_MODEL=qwen3:1.7b`, `OLLAMA_NUM_CTX=4096`, `OLLAMA_THINK=false`, `OLLAMA_KV_CACHE_TYPE=q8_0`. |
| `/ask` misses new guides after upload | Bot still holds stale process state or wrong path. | Deploy with `./scripts/pushKb.sh ... <service-name>` (rotates `lancedb.prev` and restarts cleanly). |
| Bad ingest pushed to production | Corrupted or mis-tagged manifest build. | Roll back immediately: stop bot, swap `data/lancedb.prev` back to `data/lancedb`, restart bot. |
