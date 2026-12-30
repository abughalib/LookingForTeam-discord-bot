# Retrieval, Routing & Multi-Step RAG

This document explains how `/ask` turns a player's question into grounded, version-aware passages before calling the LLM for synthesis.

---

## 1. Deterministic Query Router

Implemented in [`utils/ai/queryProcessor.ts`](../../utils/ai/queryProcessor.ts) (`routeQuery`). Runs locally in `< 1 ms` so small CPU models never waste time on flaky tool-calling loops:

| Intent | Trigger Examples | Target Data Source |
| :--- | :--- | :--- |
| `live_tick` | *"when was the last BGS tick?"*, *"next tick time in Sol?"* | Existing [`EdServerTickClient`](../../utils/edServerTick.ts) (`edservertick.de`) |
| `live_system` | *"who controls Shinrarta Dezhra right now?"*, *"current factions in Sol"* | Existing [`EDSM`](../../utils/edsm.ts) API |
| `out_of_scope` | *"write a python script..."*, *"recipe for cake"* (unless explicit ED context appears) | Instant polite refusal (0 LLM calls) |
| `fresh_web` | *"latest patch notes"*, *"today's CG"*, *"galnet"* | LangSearch Web Search API |
| `kb_rag` *(default)* | All game mechanics, BGS, Powerplay, Colonization, ships, engineering, AX | Multi-step LanceDB Hybrid RAG |

> **Ship-name guard:** `"python"` is both a programming language and an *Elite Dangerous* ship. Explicit off-topic patterns (like `write a python script`) reject properly unless clear ED context is present, while *"Best Python mining build for laser mining?"* stays routed to `kb_rag`.

---

## 2. Multi-Step Query Decomposition

Single-query RAG struggles on compound questions such as:
> *"tell me about the BGS and how it affects the economy like BOOM state"*

In [`utils/ai/llm.ts`](../../utils/ai/llm.ts) (`planSubQueries`), `/ask` splits complex questions into **1–4 focused sub-queries**:

1. **Primary (when Gemini is available):** Calls `gemini-3.1-flash-lite` in JSON mode (`{"queries":[...]}`) with a 6s timeout to extract standalone sub-queries covering overview, mechanics, effects, and triggers.
2. **Instant fallback (deterministic, 0 ms):** [`decomposeQueryDeterministic`](../../utils/ai/queryProcessor.ts) splits compound clauses (`and how/what/why/when`, `also`, `;`), detects named BGS states (`boom`, `bust`, `famine`, `outbreak`, `lockdown`, `civil liberty`, `investment`, `war`, `election`, `expansion`, `retreat`, etc.), and splits general BGS overview vs. economy vs. state-specific trigger/effect queries.

---

## 3. ED Glossary Expansion & Embedding Prefixes

- **BM25 acronym expansion (`expandQueryForFts`):** Appends full terms for Tantivy FTS *only* (without distorting natural phrasing sent to dense embeddings/reranking):
  - `bgs` → `background simulation`, `inf` → `influence`, `rep` → `reputation`, `cz` → `conflict zone`, `bh` → `bounty hunting`, `cb` → `combat bond`, `ax` → `anti-xeno thargoid`, `pp2` → `powerplay 2.0`, `fsd` → `frame shift drive`, `fc` → `fleet carrier`, `pmf` → `player minor faction`, `hazres` → `hazardous resource extraction site`, etc.
- **Model-aware embedding prefixes (`formatTextForEmbedding` in [`utils/ai/embedding.ts`](../../utils/ai/embedding.ts)):**
  - `bge-*`: prepends `"Represent this sentence for searching relevant passages: "` to **queries only** (documents stay unprefixed).
  - `nomic-embed-*`: `search_query: ` / `search_document: `.
  - `e5-*`: `query: ` / `passage: `.
  - Truncates defensively at `OLLAMA_EMBED_MAX_CHARS` (default `1850`).

> **Critical invariant:** The embedding model (`OLLAMA_EMBED_MODEL`) used on the production server **must match** the model and dimension used when building `data/lancedb/` on your MacBook. `vectorStore.ts` logs an explicit mismatch error if dimensions diverge.

---

## 4. Native LanceDB Hybrid Search (Dense + BM25 + RRF)

Implemented in [`utils/ai/vectorStore.ts`](../../utils/ai/vectorStore.ts) (`hybridSearchDocuments`). Uses `@lancedb/lancedb`'s built-in Rust stack — **zero external vector DB daemon**:

- **Dense vector branch:** `table.query().nearestTo(queryVector)`
- **BM25 FTS branch:** Tantivy index created with `Index.fts({ withPosition: true, baseTokenizer: "simple", language: "English", lowercase: true, stem: true, removeStopWords: true, asciiFolding: true })`
- **Rank fusion:** Built-in `lancedb.rerankers.RRFReranker.create(60)` merges both rankings cleanly.
- **Multi-step merge (`retrieveMultiStepKnowledgeBase` in [`utils/ai/tools.ts`](../../utils/ai/tools.ts)):**
  - Runs hybrid search in parallel for each sub-query (`perQueryLimit = 12`).
  - Deduplicates chunks by `id` and awards a **cross-subquery hit bonus** (`+10%` per additional sub-query matched, capped at `+25%`).
  - Calls `table.checkoutLatest()` before searching so live updates become visible without restarting the bot.
  - Falls back gracefully to dense vector search if an older table lacks an FTS index (logging a clear `--rebuild-index` hint).

---

## 5. Reranking, Priority/Recency Boost & Score Gating

Implemented in [`utils/ai/reranker.ts`](../../utils/ai/reranker.ts):

1. **Pluggable Reranker (`AI_RERANKER`):**
   - `none` *(default — `NoopReranker`)*: Uses scaled LanceDB RRF scores (`min(1, rrfScore * 30)`) with **0 MB extra RAM**.
   - `onnx` *(`LocalOnnxReranker`)*: Dynamically imports `@huggingface/transformers` and scores `[query, chunk]` pairs on CPU with quantized `Xenova/ms-marco-MiniLM-L-6-v2` (sigmoid-normalized to `[0, 1]`).
2. **Bounded Version / Priority / Recency Multiplier (`computePriorityRecencyMultiplier`):**
   $$\text{Multiplier} = \operatorname{clamp}_{[0.92,\, 1.25]}\!\Bigl(1 + \underbrace{\frac{\text{priority}-5}{5}\cdot 0.12}_{\text{authority}} + \underbrace{0.10 \cdot e^{-\text{ageDays}/540}}_{\text{recency}} + \underbrace{\min(0.03,\, \log_{10}(\text{version})\cdot 0.01)}_{\text{version}}\Bigr)$$
   Bounded so an irrelevant newer guide can never outrank a genuinely relevant older one, while a newer/higher-priority version of the same topic always wins ties.
3. **Score Gate (`applyScoreGate`):**
   - Default minimum: `0.30` (`none`/RRF) or `0.35` (`onnx`).
   - If the best hit falls below threshold, `/ask` **refuses to force bad chunks into the LLM** and falls back to LangSearch web search (or reports clearly that no confident match was found).
4. **Adjacent Chunk Expansion:**
   If the #1 accepted chunk is shorter than `700` chars, pulls `±1` neighboring chunk from the same `docId` to avoid cut-off explanations or missing table rows.
5. **Targeted Web Gap-Fill:**
   If one sub-query in a multi-part question had weak/no local hits while others succeeded, and `LANGSEARCH_API_KEY` is set, `/ask` fetches `2` web snippets for *only* that missing sub-query and labels the answer origin `Guides + Web`.

> **Note on LangSearch:** LangSearch sunset its standalone Rerank API (`langsearch-reranker-v1`). [`utils/ai/webSearch.ts`](../../utils/ai/webSearch.ts) uses LangSearch solely for web search fallback and returns structured titles + URLs for clickable Discord citations.
