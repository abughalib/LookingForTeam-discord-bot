# LookingForTeam Discord Bot — Complete Installation & AI Setup Guide

This guide covers everything needed to install, configure, run, test, and set up the `/ask` Hybrid RAG AI knowledge base for the **LookingForTeam** *Elite Dangerous* Discord bot.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Installation](#2-installation)
3. [Environment Variables (`.env`)](#3-environment-variables-env)
4. [Database Setup (Prisma 7 + SQLite)](#4-database-setup-prisma-7--sqlite)
5. [Running the Bot](#5-running-the-bot)
6. [Testing & Verification](#6-testing--verification)
7. [Setting Up `/ask` AI & Hybrid RAG (Ollama + LanceDB)](#7-setting-up-ask-ai--hybrid-rag-ollama--lancedb)
8. [Ingesting Knowledge & Evaluating Retrieval](#8-ingesting-knowledge--evaluating-retrieval)
9. [Curated Elite Dangerous Guides, PDFs & Data Sources](#9-curated-elite-dangerous-guides-pdfs--data-sources)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Prerequisites

| Tool | Required Version | Notes |
| :--- | :--- | :--- |
| **Node.js** | `>= 26.0.0` | Matches `package.json` `engines` and `Dockerfile` (`node:26-slim`). |
| **npm** | `>= 11.0.0` | Bundled with Node 26. |
| **Git** | Any recent | To clone the repository. |
| **Discord Bot Token** | Required | From the [Discord Developer Portal](https://discord.com/developers/applications) with `bot` and `applications.commands` scopes. |
| **Ollama** | Optional (for `/ask`) | Only needed if you enable the local `/ask` AI command. |
| **Docker / Compose** | Optional | Alternative deployment method. |

> **Discord Permissions Reminder:** When inviting the bot to your server, enable **Send Messages**, **Embed Links**, **Read Message History**, and **Use Slash Commands**.

---

## 2. Installation

```bash
git clone https://github.com/abughalib/LookingForTeam-discord-bot.git
cd LookingForTeam-discord-bot
npm ci
```

*(Use `npm install` instead of `npm ci` only if you intend to modify dependencies.)*

> **Note on native modules:** `better-sqlite3` and `@lancedb/lancedb` ship prebuilt binaries for Linux x64 and `aarch64` (ARM64). On Oracle Linux / Debian / Ubuntu, if `npm ci` falls back to building from source, install `python3`, `make`, and `g++` / `gcc-c++`.

---

## 3. Environment Variables (`.env`)

Create a `.env` file in the project root (it is already in `.gitignore`).

### Required & Core Settings

```env
# Discord bot token (required)
LOOKING_FOR_TEAM_BOT_TOKEN="your_discord_bot_token_here"

# SQLite database path for Prisma 7 (must start with file:)
DATABASE_URL="file:./database.db"
```

### Optional `/ask` AI & Hybrid RAG Settings

All of these have safe defaults tuned for a **4-core ARM (`aarch64` Neoverse-N1) server with 5–6 GB RAM**:

```env
# Ollama shared default URL (used when EMBED_BASE_URL / LLM_BASE_URL aren't set)
OLLAMA_HOST="http://localhost:11434"

# Embedding server (can be completely separate from inference!)
# EMBED_BASE_URL="http://192.168.31.191:11434"
# EMBED_API="ollama"   # auto-detected: /v1 -> openai, otherwise ollama
# EMBED_API_KEY=""
# EMBED_MODEL="dengcao/Qwen3-Embedding-0.6B:Q8_0"
OLLAMA_EMBED_MODEL="dengcao/Qwen3-Embedding-0.6B:Q8_0"
OLLAMA_EMBED_MAX_CHARS=1850

# Fallback LLM server (separate from embeddings; supports Ollama or OpenAI/LM Studio!)
# LLM_BASE_URL="http://192.168.31.204:1234/v1"
# LLM_API="openai"
# LLM_API_KEY=""
# LLM_MODEL="openai/gpt-oss-20b"
# LLM_MAX_TOKENS=1500
OLLAMA_MODEL="qwen3:1.7b"

# CPU & memory tuning
OLLAMA_NUM_CTX=4096
OLLAMA_NUM_PREDICT=640
OLLAMA_NUM_THREAD=4
OLLAMA_KEEP_ALIVE="10m"

# Set to "true" only if you want Qwen3 reasoning/thinking mode (much slower on CPU)
OLLAMA_THINK="false"

# Optional reranker: "none" (uses built-in LanceDB RRF, 0 MB extra RAM) or "onnx"
AI_RERANKER="none"
AI_RERANKER_MODEL="Xenova/ms-marco-MiniLM-L-6-v2"
# Optional confidence threshold override in [0, 1] (default: 0.30 for RRF, 0.35 for onnx)
# AI_RERANK_MIN_SCORE=0.30

# Optional Gemini Flash-Lite primary LLM (free tier; automatically falls back to local Ollama
# on HTTP 429 rate limits, outages, or timeouts via built-in circuit breaker)
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-3.1-flash-lite"
GEMINI_TIMEOUT_MS=12000

# Optional LangSearch Web Search API key (used ONLY for web search fallback;
# LangSearch discontinued its standalone Rerank API)
LANGSEARCH_API_KEY=""

# MacBook / workstation ingest-only LLM for --contextualize / --hypothetical-questions
# (not needed on the production Discord server)
# OLLAMA_INGEST_MODEL="qwen3:8b"
```

---

## 4. Database Setup (Prisma 7 + SQLite)

This project uses **Prisma 7** with `@prisma/adapter-better-sqlite3` and [`prisma.config.ts`](prisma.config.ts).

1. **Generate the Prisma client** (required after every `git pull`, `npm install`, or schema change):
   ```bash
   npx prisma generate
   ```

2. **Apply migrations** (recommended for production):
   ```bash
   npx prisma migrate deploy
   ```

   If you are setting up a **fresh local/dev database** where migration history is empty or out of sync, use:
   ```bash
   npx prisma db push
   ```

3. **Verify `DATABASE_URL` format:**
   Prisma 7 reads `DATABASE_URL` via `prisma.config.ts` and requires the `file:` scheme for SQLite:
   ```bash
   DATABASE_URL="file:./database.db" npx prisma migrate deploy
   ```

---

## 5. Running the Bot

### Development (`ts-node`)

```bash
npm run start
```

### Production (Compiled JS — lower RAM & faster startup)

```bash
npm run build
node dist/index.js
```

### Docker / Docker Compose

Update `LOOKING_FOR_TEAM_BOT_TOKEN` (and optionally `DATABASE_URL`, `OLLAMA_HOST`, `LANGSEARCH_API_KEY`) in [`docker-compose.yml`](docker-compose.yml), then run:

```bash
docker compose up -d --build
```

> **Linux note:** If running Ollama on the host outside Docker, set `OLLAMA_HOST="http://host.docker.internal:11434"` (with `extra_hosts: ["host.docker.internal:host-gateway"]` in Compose) or use `--network host`.

### Optional `systemd` Service (Linux Server)

Create `/etc/systemd/system/lookingforteam.service`:

```ini
[Unit]
Description=LookingForTeam Discord Bot
After=network.target ollama.service

[Service]
Type=simple
User=teambot
WorkingDirectory=/home/teambot/LookingForTeam-discord-bot
EnvironmentFile=/home/teambot/LookingForTeam-discord-bot/.env
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now lookingforteam
sudo journalctl -u lookingforteam -f
```

---

## 6. Testing & Verification

```bash
# Type-check source and tests
npm run typecheck

# Compile TypeScript build
npm run build

# Run full test suite (pushes schema to temp test.db, runs Jest, cleans up)
bash run-tests.sh

# Run only unit tests (after test DB exists)
npm run test:unit
```

---

## 7. Setting Up `/ask` AI & Hybrid RAG (Ollama + LanceDB)

The `/ask` command uses a **Multi-Step Hybrid RAG pipeline**:
1. **Deterministic query router** — routes live tick queries to `edservertick.de`, live system state/factions to EDSM, fresh news/patch notes to LangSearch, and game mechanics to the local knowledge base.
2. **Multi-step query decomposition** — breaks compound questions (e.g., *"tell me about the BGS and how it affects the economy like BOOM state"*) into 2–4 focused sub-queries using Gemini Flash-Lite JSON planning when available, or an instant deterministic splitter when offline/rate-limited.
3. **ED glossary expansion + parallel LanceDB Hybrid Search** — runs **dense vector search** (`bge-small-en-v1.5`) + **Tantivy BM25 Full-Text Search** (`Index.fts`) fused via Rust **`RRFReranker`** per sub-query, rewards chunks matching multiple sub-queries, and applies a bounded **version / priority / recency boost** so newer guides win ties.
4. **Targeted web gap-fill & score gate** — if a sub-query isn't covered locally, tops up *just* the missing detail via **LangSearch Web Search** (if `LANGSEARCH_API_KEY` is configured).
5. **Gemini-first synthesis → Ollama fallback** — uses free-tier **Gemini Flash-Lite** first for fast, zero-CPU answers, and automatically trips a circuit breaker cooldown to fall back seamlessly to local **Ollama (`qwen3:1.7b`)** on `429` rate limits, timeouts, or outages.
6. **Discord UX** — progressive status edits, `Sources` field with version/date tags, origin + provider footer (`Local Guides • Gemini • 2-step search`), plus **Share in Channel**, **Search Web**, and **Close** buttons.

### 7.1 Install Ollama (Linux x64 & ARM64 / Oracle Linux 10)

```bash
curl -fsSL https://ollama.com/install.sh | sh
```

### 7.2 Low-RAM / ARM Neoverse-N1 Tuning (Recommended)

Edit the Ollama systemd service (`sudo systemctl edit ollama`) and add:

```ini
[Service]
Environment="OLLAMA_NUM_PARALLEL=1"
Environment="OLLAMA_MAX_LOADED_MODELS=2"
Environment="OLLAMA_FLASH_ATTENTION=1"
Environment="OLLAMA_KV_CACHE_TYPE=q8_0"
```

Reload Ollama:

```bash
sudo systemctl daemon-reload
sudo systemctl restart ollama
```

Why these matter on **4× Neoverse-N1 + 5–6 GB RAM**:
- `OLLAMA_NUM_PARALLEL=1` prevents concurrent requests from multiplying KV cache memory.
- `OLLAMA_MAX_LOADED_MODELS=2` keeps both the tiny embedder and the SLM warm in RAM.
- `OLLAMA_FLASH_ATTENTION=1` + `OLLAMA_KV_CACHE_TYPE=q8_0` roughly halves KV cache RAM usage.
- Total peak stack RAM (OS + Node + SQLite + LanceDB + embedder + `qwen3:1.7b`) stays around **~1.7–3.0 GB**, leaving generous headroom.

### 7.3 Pull Models

```bash
# Embedding model (~70-120 MB RAM, 384-dim)
ollama pull qllama/bge-small-en-v1.5

# Recommended baseline chat model (~1.1-1.3 GB weights)
ollama pull qwen3:1.7b
```

| Model | Approx. Size | Best For |
| :--- | :--- | :--- |
| **`qwen3:1.7b`** *(Default)* | ~1.1–1.3 GB | Best factual grounding per GB on 5–6 GB RAM. Thinking disabled by default (`OLLAMA_THINK=false`). |
| **`lfm2.5:1.2b`** | ~0.7–0.9 GB | Fastest tokens/sec and lowest RAM usage. |
| **`lfm2.5:2.6b`** | ~1.6–1.9 GB | Good speed/quality step-up if RAM headroom allows. |
| **`qwen3.5:2b`** | ~1.3–1.5 GB | Slightly stronger RAG synthesis than 1.7B; benchmark first on your VM. |
| *`qwen3:4b` / `gemma3:4b-it-qat`* | ~2.5–3.5 GB | Best quality, but **tight and slower** on 4 vCPUs / 5–6 GB RAM. |

> **Quick benchmark tip:** After pulling a model, test its real speed on your server with:
> `ollama run qwen3:1.7b --verbose "Summarize how Conflict Zones decide a war in Elite Dangerous in 3 bullet points."`

### 7.4 Optional Local ONNX Cross-Encoder Reranker

By default `AI_RERANKER="none"` uses LanceDB's zero-RAM Rust RRF scores. If your retrieval benchmark (`npm run eval:rag`) shows you want extra precision and you have ~150–180 MB RAM to spare:

```bash
npm install @huggingface/transformers
```

Then set in `.env`:

```env
AI_RERANKER="onnx"
AI_RERANKER_MODEL="Xenova/ms-marco-MiniLM-L-6-v2"
```

---

## 8. Ingesting Knowledge & Evaluating Retrieval

The ingestion script [`scripts/ingestPdf.ts`](scripts/ingestPdf.ts) supports **PDF** (with per-page citations), **Markdown (`.md`)**, **HTML (`.html`)**, and **plain text (`.txt`)**.

It automatically:
- Preserves headings, bullet lists, and tables
- Tracks `section` and `pageStart`/`pageEnd` metadata
- Prepends contextual retrieval headers into `searchText`
- Uses SHA-256 content hashes to skip unchanged files on re-run
- Rebuilds the native LanceDB Tantivy **BM25 FTS index**

> **Upgrading from an older `data/lancedb` table?** Always pass `--rebuild-index` once so LanceDB uses the new flat schema (`docId`, `searchText`, `section`, `pageStart`, `pageEnd`, `tags`, `patchEra`).

### Single File or URL

```bash
npx ts-node scripts/ingestPdf.ts --rebuild-index \
  ./docs/guides/bgsguide.pdf bgs-guide \
  --title "BGS Complete Guide" \
  --tags bgs,factions,states \
  --patch-era timeless
```

Or directly from a URL:

```bash
npx ts-node scripts/ingestPdf.ts \
  https://sinc.science/bgsguide.pdf bgs-guide \
  --title "BGS Complete Guide" \
  --tags bgs,factions,states
```

### Folder of Guides (Markdown / PDF / TXT / HTML)

```bash
npx ts-node scripts/ingestPdf.ts --dir ./docs/guides --tags elite
```

### Reproducible Manifest Workflow (Recommended)

Because `data/lancedb/` is gitignored, copy [`docs/kb-sources.example.json`](docs/kb-sources.example.json) to `docs/kb-sources.json`, edit your sources, and run:

```bash
npx ts-node scripts/ingestPdf.ts --rebuild-index --manifest docs/kb-sources.json
```

Useful flags:
- `--version <N>` — sortable numeric version (e.g. `4` or `202606`); higher versions win ties
- `--published-at <YYYY-MM-DD>` — publication date for recency boosting & citations
- `--priority <1-10>` — authority/priority boost (default `5`; latest authoritative guides `8–10`)
- `--supersedes <id1,id2>` — automatically delete older `docId` chunks when this version is ingested
- `--contextualize` — *(MacBook/workstation only)* prepend 1–2 sentence LLM situational blurb per chunk via `OLLAMA_INGEST_MODEL`
- `--hypothetical-questions` — *(MacBook/workstation only)* pre-generate 2–3 casual gamer questions per chunk (offline reverse-HyDE)
- `--force` — re-embed even if the file's SHA-256 hash matches what is already stored
- `--rebuild-index` — drop and recreate the entire `ed_knowledge` table cleanly

### 8.1 MacBook (48GB) Heavy Ingest → Deploy to Linux Server

You can do **all** image/diagram transcription, LLM enrichment, and vectorization on your MacBook GPU and push the finished `data/lancedb/` folder to `mrbsdemo-ol10` (0 MB extra server RAM):

```bash
# 1. (MacBook) Convert image/diagram-heavy PDF pages to Markdown via local VLM
pip install pymupdf requests
ollama pull qwen3-vl:8b
python3 scripts/pdfToMarkdownVlm.py ./guides/bgsguide.pdf ./docs/guides/bgsguide.md

# 2. (MacBook) Ingest with versioning, contextual blurbs & hypothetical questions
#    IMPORTANT: keep OLLAMA_EMBED_MODEL identical on MacBook and server!
OLLAMA_INGEST_MODEL="qwen3:8b" npx ts-node scripts/ingestPdf.ts \
  --rebuild-index --manifest docs/kb-sources.json \
  --contextualize --hypothetical-questions

# 3. (MacBook) Benchmark retrieval quality before deploying
npm run eval:rag

# 4. (MacBook -> Server) Safe rsync + staging swap + rollback backup (data/lancedb.prev)
./scripts/pushKb.sh teambot@mrbsdemo-ol10 ~/LookingForTeam-discord-bot lookingforteam
```

### Evaluate Retrieval Quality (`Vector` vs `BM25` vs `Hybrid` vs `Rerank`)

After ingesting your guides, run the golden eval suite ([`tests/eval/rag_golden.jsonl`](tests/eval/rag_golden.jsonl)):

```bash
npm run eval:rag
```

This prints **Hit@3**, **Hit@5**, **MRR**, and **p50/p95 latency** side-by-side for:
1. `Vector-Only`
2. `BM25-Only`
3. `Hybrid (RRF)`
4. `Hybrid + <active reranker>`

Add your own real squadron questions to `tests/eval/rag_golden.jsonl` whenever you add new guides (Powerplay 2.0, Colonization, AX, Mining, etc.).

---

## 9. Curated Elite Dangerous Guides, PDFs & Data Sources

Markdown source repositories work **best** for RAG (clean headings, tables, zero PDF OCR quirks), followed by structured PDFs and single-page web guides.

### Background Simulation (BGS) — Top Priority

| Resource | Format | URL | Why It's Great |
| :--- | :--- | :--- | :--- |
| **Complete BGS Guide** (Sirius Inc / ED BGS Science) | Direct PDF | `https://sinc.science/bgsguide.pdf` | The definitive community BGS manual covering states, ticks, conflicts, influence caps, expansion, and retreat. |
| **ED BGS Science Repo** (`vanderaj/edbgs-science`) | GitHub Markdown | `https://github.com/vanderaj/edbgs-science` | Original Markdown source files and BGS experiments — cleanest possible format for RAG ingestion! |

Example commands:

```bash
# Ingest the BGS PDF directly
npx ts-node scripts/ingestPdf.ts --rebuild-index \
  https://sinc.science/bgsguide.pdf bgs-guide \
  --title "BGS Complete Guide" \
  --tags bgs,factions,states

# OR clone the Markdown source repo and ingest the .md guides
git clone https://github.com/vanderaj/edbgs-science.git /tmp/edbgs-science
npx ts-node scripts/ingestPdf.ts --dir /tmp/edbgs-science --tags bgs,science
```

### Powerplay 2.0 & System Colonization (Trailblazers)

| Resource | Format | URL | Notes |
| :--- | :--- | :--- | :--- |
| **New Pilots Initiative (NEWP)** | Web Guides | `https://newp.io` | Regularly updated guides covering Powerplay 2.0, System Colonisation, Engineering, Mining, and careers. |
| **CMDR Mechan Colonization Mega Guide** | Forum Thread | Search *"CMDR Mechan Colonization Mega Guide"* on `forums.frontier.co.uk` | Detailed breakdown of Tier requirements, starports, surface hubs, and system economy metrics. |
| **BGS-Tally** (reference data) | GitHub | Check `BGS-Tally` / `EliteNexus` repos | Useful reference for BGS, Powerplay 2.0, and Colonization mechanics/structures. |

### Thargoids, Anti-Xeno (AX), Guardians & Exobiology

| Resource | Format | URL | Notes |
| :--- | :--- | :--- | :--- |
| **Anti-Xeno Initiative (AXI) Wiki** | Web Wiki | `https://wiki.antixenoinitiative.com/` | Best AX combat guide: ship builds, Cold Orbiting, flakking swarms, and Interceptor tactics. |
| **AXI Website** | Web | `https://antixenoinitiative.com/` | Meta builds, controls, and Thargoid war guidance. |
| **Canonn Research Group** | Web Wiki / Data | `https://canonn.science` | Guardians, Thargoids, Barnacles, Bioforge/Exobiology, and lore research. |
| **Canonn Maps & Codex** | Web | `https://canonn.tech` | Coordinates and structured discoveries for alien sites and flora. |

### Engineering, Mining, Exploration & Live Databases

| Resource | Format | URL | Notes |
| :--- | :--- | :--- | :--- |
| **Wanderer's Toolbox** (incl. Fox's Engineer Guide) | Web | `https://wanderer-toolbox.com` | Step-by-step engineer unlocks, material farming, and exploration loops. |
| **r/EliteMiners Wiki** | Web Wiki | `https://www.reddit.com/r/EliteMiners/wiki` | Best reference for laser mining, core mining, hotspots, and ship setups. |
| **Inara.cz** | Live Web DB | `https://inara.cz` | Live market prices, engineering recipes, CGs, faction states, and Powerplay data. |
| **EDSM / Coriolis / EDSY** | Live Tools | `https://www.edsm.net`, `https://coriolis.io`, `https://edsy.org` | Star systems, live faction history (already integrated into this bot!), and ship fittings. |

### Tips for Adding Web Guides Cleanly
- Save individual guide pages you want into `./docs/guides/` as `.md` (or `.html`) and ingest with `--dir ./docs/guides`.
- Tag documents with `--patch-era` (`timeless`, `pp2`, `trailblazers`) so outdated mechanics are easy to track and re-ingest when Frontier patches the game.
- **Keep it targeted & respectful:** Do not bulk-scrape live databases (Inara/EDSM) — this bot already queries live APIs directly for ticks and system info! For wikis/guides, download only the specific reference pages you need and respect each community's license/terms.
- Note that `data/lancedb/` is gitignored, so keep your `docs/kb-sources.json` manifest updated to rebuild your index on any machine in one command.

---

## 10. Troubleshooting

### Prisma `TSError: Property 'participant' does not exist`
The generated Prisma client is out of date on that machine:
```bash
npm install
npx prisma generate
```

### Prisma `Error: P1013: The provided database string is invalid`
Ensure `DATABASE_URL` starts with `file:` (e.g. `file:./database.db` in `.env` or passed inline):
```bash
DATABASE_URL="file:./database.db" npx prisma migrate deploy
```

### `/ask` says Ollama is offline
Start the Ollama service and verify models are pulled:
```bash
sudo systemctl status ollama   # or run: ollama serve
ollama list
```

### `/ask` says legacy table schema or returns weak results
Rebuild the LanceDB index once with the new flat schema + Tantivy BM25 FTS index:
```bash
npx ts-node scripts/ingestPdf.ts --rebuild-index --manifest docs/kb-sources.json
```

### Embedding dimension mismatch warning
This happens if you switch `OLLAMA_EMBED_MODEL` (e.g. from `bge-small-en-v1.5` 384-dim to `nomic-embed-text` 768-dim) without re-ingesting. Fix with `--rebuild-index`:
```bash
npx ts-node scripts/ingestPdf.ts --rebuild-index --manifest docs/kb-sources.json
```

### Slow `/ask` responses or high RAM on 5–6 GB server
- Confirm `OLLAMA_NUM_CTX=4096`, `OLLAMA_NUM_PARALLEL=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`, and `OLLAMA_THINK=false`.
- Switch `OLLAMA_MODEL` from `qwen3:1.7b` to `lfm2.5:1.2b` if you need faster CPU responses.
- Keep `AI_RERANKER="none"` unless benchmarking confirms enough RAM headroom.
