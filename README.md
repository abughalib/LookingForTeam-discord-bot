# Looking For Team — Elite Dangerous Discord Bot

A Discord bot built for the **Elite Dangerous** community to organize wings, track Background Simulation (BGS) ticks and system intel, manage colonization builds, and answer game questions via `/ask`.

![Node.js CI](https://github.com/abughalib/LookingForTeam-discord-bot/actions/workflows/node.js.yml/badge.svg)
![Docker CI](https://github.com/abughalib/LookingForTeam-discord-bot/actions/workflows/docker-image.yml/badge.svg)

---

## Features

- **Team / Wing Finder (`/wing`, `/winghelp`)**
  - 28 activities via autocomplete (or enter your own), smart spot limits (max 4 standard, larger allowed for Open/Operations), and natural start/duration inputs (`now`, `30m`, `1h 30m`, `20:00 UTC`).
  - Interactive card buttons: **Join** (**Check status** when full), **Leave**, private **Requests** queue (**Accept** / **Decline** for the creator), and **Close** (creator or moderator with *Manage Messages*).
  - Membership notifications via DM (with **Join** / **Check status** fallback if DMs are closed) and restart-safe automatic expiry stored in SQLite (`WingTeam`).
  - Non-blocking enrichments: optional `colonization_project` linking, cached EDSM `System Intel`, and cached `Last BGS Tick`.
- **AI Assistant (`/ask`)** *(optional)*
  - Multi-step Hybrid RAG combining dense vectors (`Qwen3-Embedding-0.6B`) + native LanceDB Tantivy BM25 FTS (`RRFReranker`).
  - Grounded answers with inline citations, document versioning/priority, and **automatic diagram attachments** from `data/kb_assets/`.
  - Routes live tick/system questions directly to `edservertick.de` and EDSM, fills uncovered topics via **LangSearch**, and uses **Gemini Flash-Lite** first with automatic fallback to local Ollama or an OpenAI-compatible server (e.g., LM Studio).
  - Ephemeral replies with **Share in Channel**, **Search Web**, and **Close** buttons.
  - Deep dive: [`features/vector_search/README.md`](features/vector_search/README.md).
- **Server Tick & System Intel**
  - **`/lastservertick [system]`** — Latest tick, next estimated window, and UTC tick trend graph via `edservertick.de` + QuickChart.
  - **`/systemfaction <system>`** — Live controlling faction, influence %, and active states.
  - **`/factionhistory <system> [days]`** — Influence trend chart (1–100 days).
  - **`/systemtraffic <system>`** & **`/systemdeath <system>`** — Recent ship traffic and Commander deaths.
- **System Colonization Tracking**
  - `/colonization_add`, `/colonization_list`, `/colonization_progress`, `/colonization_join`, `/colonization_leave`, `/colonization_update`, `/colonization_remove`, `/colonization_help` with autocomplete project names, distance sorting, and cached RavenColonial progress.
- **Full Command Guide (`/help`)** — Ephemeral overview of every command and feature in the bot.

---

## Quick Start

> For full setup, `.env` options, systemd deployment, and `/ask` RAG ingestion instructions, see **[`INSTALL.md`](INSTALL.md)**.

```bash
git clone https://github.com/abughalib/LookingForTeam-discord-bot.git
cd LookingForTeam-discord-bot
npm ci
npx prisma generate
DATABASE_URL="file:./database.db" npx prisma migrate deploy
npm run build
node dist/index.js
```

**Requirements:** Node.js `>= 26.0.0`, npm `>= 11.0.0`, and a Discord bot token (`LOOKING_FOR_TEAM_BOT_TOKEN` in `.env`).

### Useful Scripts

```bash
npm start          # Dev mode (ts-node index.ts)
npm run typecheck  # Type-check source and tests
npm run build      # Compile TypeScript to dist/
bash run-tests.sh  # Full test suite (temp SQLite DB)
npm run eval:rag   # Benchmark Vector vs BM25 vs Hybrid RRF
```

### Docker

```bash
docker compose up -d --build
```

---

## Screenshots

<details>
  <summary>Show</summary>

### Team Creation
1. Platform Selection:<br>
   ![Platform Selection](./screenshots/platform_selection.jpg)
2. Creating a New Team:<br>
   ![Create Team](./screenshots/create_team.png)
3. Activity Selection:<br>
   ![Activity Selection](./screenshots/game_activity_selection.png)
4. Team Card:<br>
   ![Team Card](./screenshots/xbox_wing_request.jpg)

### Team Requests
1. Request Team Invite:<br>
   ![Team Request](./screenshots/team_request.png)
2. Request Accepted:<br>
   ![Team Request Accepted](./screenshots/team_request_accept.png)

### System Intel
1. System Faction History:<br>
   ![System Faction History](./screenshots/system_faction_history.png)
2. System Traffic:<br>
   ![System Traffic](./screenshots/system_traffic.png)
3. System Death Info:<br>
   ![System Death Info](./screenshots/system_death_info.png)
</details>

---

## Technologies & Services

- **Core:** [Node.js](https://nodejs.org) (`>= 26`), [TypeScript](https://www.typescriptlang.org/), [discord.js](https://discord.js.org/), [Prisma 7](https://www.prisma.io/) + [SQLite](https://www.sqlite.org/) (`@prisma/adapter-better-sqlite3`), [QuickChart](https://quickchart.io/)
- **AI / RAG (optional):** [LanceDB](https://lancedb.com/), [Ollama](https://ollama.com/) / OpenAI-compatible servers (e.g., LM Studio), Gemini API (Flash-Lite), [LangSearch](https://langsearch.com/)
- **External APIs:** [edservertick.de](https://edservertick.de) (BGS ticks), [EDSM](https://www.edsm.net/) (factions, history, traffic, deaths, coordinates), [RavenColonial](https://ravencolonial.com/) (colonization progress)

---

## Contributing

Issues and pull requests are welcome! See the [Open Source Guides](https://opensource.guide/) for general contribution tips, and run `npm run typecheck && npm run build && bash run-tests.sh` before opening a PR.

---

## Credits & Knowledge Base Attribution

- **BGS Guides & Research (`edbgs-science`):** Local BGS guides and research documents used to build the `/ask` knowledge base (including *The Complete BGS Guide v4* and community conflict/exploration notes) come from **[`vanderaj/edbgs-science`](https://github.com/vanderaj/edbgs-science)** by Andrew van der Stock (CMDR Purrfect), Sirius Inc, and the ED BGS Science community, licensed under **CC0 1.0 Universal**.
  - *Note:* Any files extracted from that repository into `docs/guides/` or indexed into `data/lancedb/` are a **static snapshot/copy** taken at ingest time — **not** an upstream mirror or live-updating source. For the latest editions, errata, or to report corrections, please visit the upstream repository and the ED BGS Discord `#bgs-feedback` channel.
- *edservertick.de, EDSM, RavenColonial, QuickChart, and LangSearch are copyright of their respective owners.*
- *Elite Dangerous © 1984 – 2026 Frontier Developments Plc.*
