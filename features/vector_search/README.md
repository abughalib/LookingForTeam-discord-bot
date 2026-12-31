# Vector Search & `/ask` Multi-Step Hybrid RAG

This folder documents the complete **Vector Search, Hybrid RAG, and AI Answer Synthesis** system powering the `/ask` command in the **LookingForTeam** *Elite Dangerous* Discord bot.

## Why We Replaced Basic Cosine RAG

The original prototype ran a single dense-vector cosine lookup (`limit(5)`) and fed the results into a small LLM with up to 5 tool-calling iterations and a `32k` context window. That caused several real-world issues:

- *Elite Dangerous* acronyms and exact terms (`BGS`, `INF`, `CZ`, `BH`, `PP2.0`, `AX`, `Retreat`) were often missed by pure dense embeddings.
- Flattened PDF text lost section headings, page numbers, bullet lists, tables, and diagrams.
- Always returning top-5 chunks tricked the LLM into answering from irrelevant passages.
- Multi-part questions (e.g., *"tell me about the BGS and how it affects the economy like BOOM state"*) averaged two different topics into one weak query vector.
- Running `num_ctx: 32768` and multi-step tool loops on a `4× ARM Neoverse-N1` server with `5–6 GB RAM` was slow and memory-heavy.

## Architecture Overview

```mermaid
flowchart TD
    U["Discord user runs /ask"] --> CD["Cooldown & TTL Answer Cache"]
    CD --> R["Deterministic Query Router\n(utils/ai/queryProcessor.ts)"]

    R -->|"Out of scope"| OOS["Fast polite refusal (0 ms LLM)"]
    R -->|"Live tick"| TICK["edservertick.de API"]
    R -->|"Live system / factions"| EDSM["EDSM API"]
    R -->|"Fresh news / patch / CG"| WEB["LangSearch Web Search API"]
    R -->|"Game mechanics / guides"| DEC["Multi-Step Query Decomposer\n(Gemini JSON or deterministic)"]

    DEC --> HYB["Parallel LanceDB Hybrid Search\n(Dense Vector + Tantivy BM25 FTS → RRF)"]
    HYB --> MRG["Dedupe + Cross-Subquery Bonus\n+ Optional ONNX Reranker\n+ Bounded Version/Priority Boost"]
    MRG --> GATE{"Confident?"}
    GATE -->|"Partial gap"| GAP["Targeted LangSearch gap-fill"]
    GATE -->|"No local match"| WEB
    GATE -->|"Yes"| CTX["Version-Tagged Context + Citations"]
    GAP --> CTX
    TICK --> CTX
    EDSM --> CTX
    WEB --> CTX

    CTX --> GEM["Primary LLM: Gemini Flash-Lite\n(free tier, circuit breaker)"]
    GEM -->|"429 / 5xx / timeout / unset"| OLL["Fallback: Local Ollama qwen3:1.7b\n(serial FIFO queue, num_ctx=4096)"]
    GEM --> OUT["Discord Embed\nSources + Origin/Provider Footer\nShare / Search Web / Close"]
    OLL --> OUT
```

## Documentation Index

| Document | Contents |
| :--- | :--- |
| [INGESTION_AND_VERSIONING.md](INGESTION_AND_VERSIONING.md) | Multi-format chunking, flat LanceDB schema, MacBook 48GB VLM PDF→Markdown, offline LLM enrichment, document versioning/priority/supersession, and CLI flags. |
| [RETRIEVAL_AND_ROUTING.md](RETRIEVAL_AND_ROUTING.md) | Deterministic router, multi-step query decomposition, ED acronym glossary, LanceDB BM25 + Vector RRF, reranking, priority/recency formula, score gating, and embedding prefixes. |
| [LLM_AND_DEPLOYMENT.md](LLM_AND_DEPLOYMENT.md) | Gemini-first synthesis + Ollama fallback circuit breaker, Neoverse-N1 memory budget, concurrency/cooldown/caching, Discord button UX, `pushKb.sh` deploy workflow, and full env var table. |
| [EVALUATION_AND_TESTING.md](EVALUATION_AND_TESTING.md) | `npm run eval:rag` benchmark harness, golden dataset, unit tests, and common troubleshooting steps. |

## Codebase Map

| File | Responsibility |
| :--- | :--- |
| [`utils/ai/index.ts`](../../utils/ai/index.ts) | Public entry points (`askEliteDangerousAI`, `askEliteDangerousAIDetailed`, `addDocumentToKnowledgeBase`). |
| [`utils/ai/vectorStore.ts`](../../utils/ai/vectorStore.ts) | LanceDB connection, flat Arrow schema, Tantivy BM25 FTS index, hybrid RRF search, `checkoutLatest()`, neighbor expansion, `docId` deletion. |
| [`utils/ai/embedding.ts`](../../utils/ai/embedding.ts) | Ollama `/api/embed` batch client with model-aware prefixes (`bge-*`, `nomic-embed-*`, `e5-*`) and length guard. |
| [`utils/ai/ingest.ts`](../../utils/ai/ingest.ts) | Structure-aware chunker (`.pdf`, `.md`, `.html`, `.txt`), contextual headers, SHA-256 skip check, hard supersession, optional offline enrichment. |
| [`utils/ai/enrich.ts`](../../utils/ai/enrich.ts) | Workstation/MacBook-only LLM contextual summaries and hypothetical gamer questions (reverse-HyDE). |
| [`utils/ai/kbManifest.ts`](../../utils/ai/kbManifest.ts) | Declarative JSON manifest loader (`version`, `publishedAt`, `priority`, `supersedes`). |
| [`utils/ai/queryProcessor.ts`](../../utils/ai/queryProcessor.ts) | Intent router, ED acronym expansion, deterministic sub-query splitter, `<think>` stripper, citation formatter. |
| [`utils/ai/reranker.ts`](../../utils/ai/reranker.ts) | `NoopReranker` (default RRF), opt-in `LocalOnnxReranker`, bounded priority/recency multiplier, score gating. |
| [`utils/ai/tools.ts`](../../utils/ai/tools.ts) | Multi-step parallel KB retrieval, live `edservertick.de` & EDSM fetchers, structured LangSearch wrapper. |
| [`utils/ai/webSearch.ts`](../../utils/ai/webSearch.ts) | LangSearch Web Search API client returning snippets + clickable URLs. |
| [`utils/ai/gemini.ts`](../../utils/ai/gemini.ts) | Zero-dependency Gemini Flash-Lite REST client with `x-goog-api-key` header and circuit breaker. |
| [`utils/ai/concurrency.ts`](../../utils/ai/concurrency.ts) | Serial FIFO queue, per-user cooldown tracker, and TTL cache. |
| [`utils/ai/llm.ts`](../../utils/ai/llm.ts) | Orchestrator: routing, multi-step planning, retrieval, gap-fill, Gemini→Ollama synthesis, caching. |
| [`handlers/interactions/commandInteractions/askAi.ts`](../../handlers/interactions/commandInteractions/askAi.ts) | Discord `/ask` handler with live status edits, citations, provider footer, and action buttons. |
| [`handlers/interactions/buttonInteractions/askAiButtons.ts`](../../handlers/interactions/buttonInteractions/askAiButtons.ts) | `Share in Channel` and `Search Web` button handlers with in-memory token store. |
| [`scripts/ingestPdf.ts`](../../scripts/ingestPdf.ts) | Ingestion CLI supporting single files/URLs, directories, manifests, enrichment, and `--rebuild-index`. |
| [`scripts/pdfToMarkdownVlm.py`](../../scripts/pdfToMarkdownVlm.py) | Standalone MacBook/GPU full-page PDF→Markdown converter using Ollama/OpenAI VLMs (`qwen3-vl:8b` / `qwen/qwen3.5-9b`). |
| [`scripts/extractPdfImagesVlm.py`](../../scripts/extractPdfImagesVlm.py) | Selective hybrid PDF extractor: verbatim native text + VLM captions only for unique embedded images (`≥ 200×200 px`), retries, incremental `--recaption-empty`, writes `data/kb_assets/` + `[ImageAsset: ...]`. |
| [`scripts/pushKb.sh`](../../scripts/pushKb.sh) | Safe `rsync` (`data/lancedb/` + `data/kb_assets/`) → staging → `.prev` backup swap → optional restart deployment script. |
| [`scripts/evalRag.ts`](../../scripts/evalRag.ts) | Side-by-side retrieval evaluator (`Vector-Only` vs `BM25-Only` vs `Hybrid RRF` vs `Hybrid + Rerank`). |

## Future Ideas (Not Yet Implemented)

- **Optional `Follow-up` button → modal:** Keep `/ask` stateless (no sticky 30-min chat session), and only if players request it, add a `Follow-up` button that opens a 1-line Discord modal carrying the last 1–2 turns inside the existing 30-minute `aiReplyStore` token and rewrites the follow-up into a standalone search query.
