# Ingestion, Images/VLM, Offline Enrichment & Versioning

The ingestion pipeline is designed around a **"heavy workstation ingest, tiny server serve"** model: expensive work (vision OCR for images/diagrams, LLM contextual summaries, hypothetical questions) runs once on a strong machine (such as a 48GB Apple Silicon MacBook) and is baked straight into portable text/vectors inside `data/lancedb/`.

---

## 1. Flat LanceDB Schema (`KnowledgeChunk`)

Defined in [`utils/ai/vectorStore.ts`](../../utils/ai/vectorStore.ts). Replacing the old nested `metadata` struct with flat typed Arrow columns prevents schema-mismatch errors across heterogeneous documents and enables fast SQL filtering and safe `docId` deletion.

| Column | Type | Purpose |
| :--- | :--- | :--- |
| `id` | `string` | Unique chunk id (`${docId}-chunk-${chunkIndex}`). |
| `docId` | `string` | Logical document identifier used for idempotent updates & supersession. |
| `title` | `string` | Human-readable title shown in citations (e.g., `BGS Complete Guide`). |
| `source` | `string` | Original path or URL. |
| `section` | `string` | Active Markdown/PDF heading when this chunk was extracted. |
| `tags` | `string` | Comma-separated topics (e.g., `bgs,factions,states`). |
| `patchEra` | `string` | Game era tag (e.g., `timeless`, `pp2`, `trailblazers`). |
| `version` | `number` | Sortable numeric version (e.g., `4` or `202606`). Higher wins ties. |
| `publishedAt` | `string` | ISO date string (e.g., `2026-06-01`) used for recency decay & citations. |
| `priority` | `number` | Authority tier `1..10` (default `5`; authoritative latest guides `8–10`). |
| `supersedes` | `string` | Comma-separated older `docId`s retired automatically on ingest. |
| `imagePaths` | `string` | Comma-separated relative paths under `data/kb_assets/` (auto-attached in Discord `/ask` replies; max 2). |
| `pageStart` / `pageEnd` | `number` | PDF page span (`0` for non-paginated formats). |
| `chunkIndex` | `number` | 0-based order inside `docId` (used for adjacent-chunk expansion). |
| `contentHash` | `string` | SHA-256 of raw source bytes (skips unchanged re-ingests). |
| `text` | `string` | Clean body text displayed as fallback / passed to LLM. |
| `searchText` | `string` | Contextualized text used for **both** dense embedding and Tantivy BM25 FTS. |
| `vector` | `number[]` | Embedding vector (`384`-dim for `qllama/bge-small-en-v1.5`). |

---

## 2. Structure-Aware Multi-Format Chunking

Implemented in [`utils/ai/ingest.ts`](../../utils/ai/ingest.ts):

- **Formats supported:** `.pdf` (per-page extraction via `pdf-parse`), `.md` / `.markdown`, `.html` / `.htm` (strips `<script>`, `<style>`, `<nav>`, `<header>`, `<footer>` while keeping headings/lists/table separators), and `.txt`.
- **Preserves structure & strips noise:** Rejoins hyphenated line wraps, drops lone page numbers, strips embedded `data:image/...;base64,...` blobs, drops PDF Table-of-Contents dot-leader lines (`Boom ...... 106`), and ignores repeating watermark headings (`DRAFT FOR COMMENTS`, `TABLE OF CONTENTS`, etc.) — without collapsing bullet lists or tables.
- **Heading tracking:** Detects Markdown (`# ...`), numbered sections (`2.1 Conflict Zones`), and short ALL-CAPS PDF headers (`WAR AND ELECTIONS`). Section transitions always flush the current chunk so headings never bleed across topics.
- **Sizing:** Targets **`1350` chars** (~330–380 tokens, safely under BGE's 512-token limit) with **`200` chars** of overlap across consecutive chunks within the same section.
- **Single embedding pass:** Removes the old double-embedding pass (previously every sentence was embedded before chunks were embedded again).
- **Contextual header:** Every chunk's `searchText` starts with:
  ```text
  [Document: BGS Complete Guide | v4 | Updated: 2026-06-01 | Section: War & Elections | Page: 14 | Topics: bgs, factions]
  ```
- **Idempotency:** Computes a SHA-256 hash of source content and checks `getExistingDocMeta(docId)`. Unchanged files are skipped unless `version`, `priority`, `--force`, `--contextualize`, or `--hypothetical-questions` changed.
- **FTS index:** Calls `ensureFtsIndex(true)` automatically after ingestion to build the native Tantivy BM25 index on `searchText`.

---

## 3. Handling Images, Charts & Complex Tables (VLM Helper)

### Recommended: Selective Hybrid Extractor (`scripts/extractPdfImagesVlm.py`)

For long PDFs (such as the 118-page *Complete BGS Guide v4*), blind full-page VLM OCR is slow and risks prose typos. [`scripts/extractPdfImagesVlm.py`](../../scripts/extractPdfImagesVlm.py) keeps native PDF text **verbatim** and calls the VLM **only on unique embedded images** (`≥ 200×200 px`, skipping logos repeated on `> 3` pages):

- Resizes saved assets to max `1280 px` wide inside `data/kb_assets/<docId>/` (so Discord can attach the actual chart/table image directly!).
- Emits `[ImageAsset: <docId>/page-N-img-M.png]` + `> [Diagram: ...]` markers parsed into LanceDB's `imagePaths` column.
- Supports both OpenAI-compatible LM Studio (`/v1`) and Ollama (`/api/chat`), automatic **retries with adaptive `max_tokens` (`2048 → 3584 → 4096`)** for reasoning models, and incremental **`--recaption-empty`** recovery.

```bash
# 1. Extract native text + save/caption unique images via LM Studio
.venv/bin/python3 scripts/extractPdfImagesVlm.py \
  "docs/guides/The Complete BGS Guide v4.pdf" \
  docs/guides/bgs-guide-v4.md \
  --doc-id bgs-complete-guide-v4 \
  --host http://127.0.0.1:1234/v1 \
  --model qwen/qwen3.5-9b

# 2. Retry only any empty '> [Diagram: ]' blocks (saves incrementally after each image)
.venv/bin/python3 scripts/extractPdfImagesVlm.py \
  "docs/guides/The Complete BGS Guide v4.pdf" \
  docs/guides/bgs-guide-v4.md \
  --doc-id bgs-complete-guide-v4 \
  --host http://127.0.0.1:1234/v1 \
  --model qwen/qwen3.5-9b \
  --recaption-empty
```

*(Tip: drop decorative cover images like `page-1-img-*.png` so cover art doesn't attach to generic replies.)*

### Full-Page VLM Alternative (`scripts/pdfToMarkdownVlm.py`)

For scanned PDFs or pure infographics with no selectable text, run [`scripts/pdfToMarkdownVlm.py`](../../scripts/pdfToMarkdownVlm.py) instead (supports both LM Studio `/v1` and Ollama, plus `--resume`).

*(Note: for offline enrichment via [`utils/ai/enrich.ts`](../../utils/ai/enrich.ts), set `INGEST_LLM_BASE_URL` / `INGEST_LLM_MODEL` to target either Ollama or an OpenAI-compatible server like LM Studio `openai/gpt-oss-20b`. OpenAI `max_tokens` is set to `700` so reasoning models leave room for final content.)*

---

## 4. Offline MacBook Enrichment (0 MB Server Cost)

Implemented in [`utils/ai/enrich.ts`](../../utils/ai/enrich.ts), gated behind opt-in CLI flags:

- **`--contextualize`:** Calls `OLLAMA_INGEST_MODEL` (default `qwen3:8b`) to prepend a 1–2 sentence situational blurb placing the chunk within the parent guide/section (*Anthropic-style Contextual Retrieval*).
- **`--hypothetical-questions`:** Pre-generates 2–3 casual Discord-style questions each chunk directly answers (offline *reverse-HyDE / HyPE*), bridging player slang with formal guide wording at **0 ms query latency**.

Both enrichments are written into `searchText` only (keeping `text` clean) and never crash an ingest batch if a single chunk times out.

---

## 5. Versioning, Priority & Hard Supersession

When guides are updated over time (e.g., BGS v3 → v4, or Powerplay 2.0 / Colonization patches), two mechanisms keep newer docs authoritative:

1. **Hard supersession (ingest time):**
   If a manifest entry (or `--supersedes`) lists `"supersedes": ["bgs-guide-v3"]`, `ingestDocument` automatically deletes all chunks for `bgs-guide-v3` from LanceDB so contradictory old rules cannot surface.
2. **Soft priority/recency tie-breaker (query time):**
   See [RETRIEVAL_AND_ROUTING.md](RETRIEVAL_AND_ROUTING.md#5-reranking-priorityrecency-boost--score-gating) for the bounded `[0.92, 1.25]` multiplier. Additionally, `v<N>` and `publishedAt` are printed directly in every numbered `[Source]` block passed to the LLM.

### Manifest Format (`docs/kb-sources.example.json`)

```json
{
  "sources": [
    {
      "docId": "bgs-guide-v4",
      "title": "BGS Complete Guide",
      "source": "./guides/bgs-guide.md",
      "tags": ["bgs", "factions", "states", "economy"],
      "patchEra": "timeless",
      "version": 4,
      "publishedAt": "2026-06-01",
      "priority": 9,
      "supersedes": ["bgs-guide-v3"]
    }
  ]
}
```

*(Note: `data/lancedb/` is gitignored; keeping a `docs/kb-sources.json` manifest lets you reproduce the entire knowledge base in one command.)*

---

## 6. CLI Reference (`scripts/ingestPdf.ts`)

```bash
# Single file or URL
npx ts-node scripts/ingestPdf.ts <url-or-path> [doc-id] \
  [--title T] [--tags a,b] [--patch-era E] \
  [--version N] [--published-at YYYY-MM-DD] [--priority 1-10] \
  [--supersedes id1,id2] [--contextualize] [--hypothetical-questions] [--force]

# Batch manifest (recommended)
npx ts-node scripts/ingestPdf.ts --rebuild-index --manifest docs/kb-sources.json \
  --contextualize --hypothetical-questions

# Directory of PDF/MD/TXT/HTML files
npx ts-node scripts/ingestPdf.ts --dir ./docs/guides --tags elite

# Rebuild only the BM25 FTS index on an existing table
npx ts-node scripts/ingestPdf.ts --rebuild-index
```
