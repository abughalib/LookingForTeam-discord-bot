# LLM Synthesis, Discord UX & Server Deployment

This document covers the synthesis provider chain (**Gemini Flash-Lite → Local Ollama**), resource tuning for the target ARM server, Discord interaction UX, and safe MacBook → server deployment.

---

## 1. Provider Chain: Gemini Flash-Lite Primary → Ollama Fallback

Implemented across [`utils/ai/gemini.ts`](../../utils/ai/gemini.ts) and [`utils/ai/llm.ts`](../../utils/ai/llm.ts):

1. **Primary — Gemini Flash-Lite (REST, zero new npm dependencies):**
   - Enabled automatically whenever `GEMINI_API_KEY` is set.
   - Default model: `gemini-3.1-flash-lite` (override with `GEMINI_MODEL`).
   - Sends key in the `x-goog-api-key` HTTP header (never in URLs or logs).
   - Used for both fast JSON sub-query decomposition and final grounded synthesis — zero CPU/RAM load on the bot server.
2. **Automatic Circuit Breaker:**
   - HTTP **`429` (rate limit):** Opens cooldown using `Retry-After` header if present, otherwise `60s`.
   - HTTP **`5xx` / `408` / timeout / network error:** Opens a `20s` cooldown.
   - HTTP **`401` / `403` (auth):** Opens a `5m` cooldown.
   - While cooling down, requests skip Gemini immediately with zero added delay.
3. **Fallback — Local Ollama (`qwen3:1.7b`):**
   - Used whenever `GEMINI_API_KEY` is unset, cooling down, or fails.
   - Serialized via [`AsyncSerialQueue`](../../utils/ai/concurrency.ts) (max 1 active call, max queue depth `4`) so parallel Discord users never thrash RAM/CPU.
   - Strips `<think>...</think>` blocks defensively and sends `think: false` by default (`OLLAMA_THINK=false`) to eliminate slow chain-of-thought latency.
4. **No-LLM graceful degradation:**
   - If *both* Gemini and Ollama are offline/timed out after retrieval succeeds, returns the top matching snippet directly instead of a dead error.

---

## 2. Target Server Hardware Budget (`4× ARM Neoverse-N1, 5–6 GB RAM`)

| Component | Estimated Peak RAM | Notes |
| :--- | :--- | :--- |
| OS + Node.js Bot + Prisma + SQLite + LanceDB | ~350–500 MB | Embedded DBs — no extra database daemon. |
| Ollama Embedding (`qllama/bge-small-en-v1.5`) | ~70–120 MB | 384-dim, stays warm alongside SLM. |
| Optional ONNX Reranker (`ms-marco-MiniLM-L-6-v2` Q8) | ~120–180 MB | Off by default (`AI_RERANKER=none`). |
| Ollama SLM (`qwen3:1.7b`, `num_ctx=4096`, `q8_0` KV) | ~1.1–1.8 GB | Only loaded/used when falling back from Gemini. |
| **Total Peak** | **~1.7–2.6 GB** | Leaves **2.5+ GB headroom** on a 5–6 GB VM. |

Recommended Ollama `systemd` environment overrides (`sudo systemctl edit ollama`):

```ini
[Service]
Environment="OLLAMA_NUM_PARALLEL=1"
Environment="OLLAMA_MAX_LOADED_MODELS=2"
Environment="OLLAMA_FLASH_ATTENTION=1"
Environment="OLLAMA_KV_CACHE_TYPE=q8_0"
```

---

## 3. Caching, Cooldowns & Grounding Prompt

- **Per-user cooldown:** `15s` (`AppSettings.AI_USER_COOLDOWN_MS`) prevents accidental spam.
- **TTL answer cache:** `15m` (`AppSettings.AI_ANSWER_CACHE_TTL_MS`, max 100 entries) caches static `kb`, `web`, and `mixed` answers; **`live` answers are never cached** because ticks and factions change.
- **Grounding rules in `SYSTEM_PROMPT`:**
  1. Strict scope guard (Elite Dangerous & space sims only).
  2. Answer solely from numbered `[Source]` context blocks; cite inline `[1]`, `[2]`.
  3. **Version priority rule:** When two sources disagree, always trust the higher-version / newer-dated source (`v4 · 2026-06`).
  4. Cover each sub-part clearly for compound questions.
  5. Plainly admit gaps and point to **Search Web** or Inara/EDSM.
  6. Keep answers concise (<320 words) for Discord readability.

---

## 4. Discord UX

Implemented in [`handlers/interactions/commandInteractions/askAi.ts`](../../handlers/interactions/commandInteractions/askAi.ts) and [`handlers/interactions/buttonInteractions/askAiButtons.ts`](../../handlers/interactions/buttonInteractions/askAiButtons.ts):

- **Ephemeral by default** with throttled live status edits (*"Breaking down your question…"*, *"Searching Elite guides (3 angles)…"*, *"Filling a missing detail from the web…"*, *"Writing your answer with Gemini…"*).
- **`Sources` field:** Clickable Markdown links for live/web sources, and `Title · v4 · 2026-06-01 · §Section · p.14` for local guides (clamped under Discord's 1024-char field limit).
- **Footer badge:** Origin (`Local Guides` / `Live Data` / `Web Search` / `Guides + Web`), active provider (`Gemini` / `Local AI`), search step count (`3-step search`), `Cached`, and latency.
- **Action buttons** (short random token stored in `aiReplyStore` for 30m so `customId` stays well under Discord's 100-char limit):
  - **`Share in Channel`** — posts the ephemeral answer publicly for teammates.
  - **`Search Web`** — forces a fresh LangSearch query if local guides missed something.
  - **`Close`** — dismisses the ephemeral reply.

---

## 5. Safe Deployment: MacBook → Linux Server

Run [`scripts/pushKb.sh`](../../scripts/pushKb.sh) from your MacBook after ingesting and running `npm run eval:rag`:

```bash
./scripts/pushKb.sh teambot@mrbsdemo-ol10 ~/LookingForTeam-discord-bot lookingforteam
```

What it does:
1. `rsync -avz --delete data/lancedb/` → remote `data/lancedb_staging/` (never touches live files mid-transfer).
2. Stops the `systemd` service briefly (when a service name is supplied).
3. Rotates existing `data/lancedb` → `data/lancedb.prev` (instant rollback backup).
4. Moves `data/lancedb_staging` → `data/lancedb`.
5. Starts the service and prints status.

---

## 6. Complete Environment Variable Reference

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | *(unset)* | Enables Gemini Flash-Lite as primary LLM (free tier). |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Gemini model name (`gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`, etc.). |
| `GEMINI_TIMEOUT_MS` | `12000` | Request timeout before tripping fallback to Ollama. |
| `OLLAMA_HOST` | `http://localhost:11434` | Ollama API base URL. |
| `OLLAMA_MODEL` | `qwen3:1.7b` | Local fallback chat model. |
| `OLLAMA_EMBED_MODEL` | `qllama/bge-small-en-v1.5` | Query & ingest embedding model (**must match MacBook & server**). |
| `OLLAMA_EMBED_MAX_CHARS` | `1850` | Defensive character cap before calling `/api/embed`. |
| `OLLAMA_NUM_CTX` | `4096` | Context window for local Ollama synthesis. |
| `OLLAMA_NUM_PREDICT` | `640` | Max generated tokens for local Ollama synthesis. |
| `OLLAMA_NUM_THREAD` | `4` | CPU threads matching Neoverse-N1 core count. |
| `OLLAMA_KEEP_ALIVE` | `10m` | Keeps models warm in memory between requests. |
| `OLLAMA_THINK` | `false` | Enable Qwen3 reasoning tokens (slower on CPU). |
| `OLLAMA_INGEST_MODEL` | `qwen3:8b` | Workstation-only model for `--contextualize` / `--hypothetical-questions`. |
| `OLLAMA_INGEST_TIMEOUT_MS` | `60000` | Timeout per chunk during offline enrichment. |
| `AI_RERANKER` | `none` | `none` (built-in RRF) or `onnx` (opt-in CPU cross-encoder). |
| `AI_RERANKER_MODEL` | `Xenova/ms-marco-MiniLM-L-6-v2` | ONNX model ID when `AI_RERANKER=onnx`. |
| `AI_RERANK_MIN_SCORE` | `0.30` (`0.35` onnx) | Confidence gate threshold in `[0, 1]`. |
| `LANGSEARCH_API_KEY` | *(unset)* | Enables LangSearch web fallback, partial gap-fill, and `Search Web` button. |
