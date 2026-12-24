# Looking For Team invite discord bot.

**Specifically Designed for Elite Dangerous Community.**

![image](https://github.com/abughalib/LookingForTeam-discord-bot/actions/workflows/node.js.yml/badge.svg)
![image](https://github.com/abughalib/LookingForTeam-discord-bot/actions/workflows/docker-image.yml/badge.svg)

## Table of Contents

- [Looking For Team invite discord bot.](#looking-for-team-invite-discord-bot)
  - [Table of Contents](#table-of-contents)
  - [Technologies](#technologies)
  - [Dependencies on Websites](#dependencies-on-websites)
  - [Screenshots](#screenshots)
    - [Screenshot of Team Creations](#screenshot-of-team-creations)
    - [Screenshot of Team Request](#screenshot-of-team-request)
    - [Screenshot of Other Features](#screenshot-of-other-features)
  - [Configure](#configure)
  - [Build](#build)
  - [Run dev mode](#run-dev-mode)
  - [Run production mode](#run-production-mode)
- [Features](#features)
- [Features in Progress](#features-in-progress)
- [Future Plans](#future-plans)
- [Contribution](#contribution)
- [Configure it for Different Game.](#configure-it-for-different-game)
- [Info](#info)

## Technologies

This project is created with:

- [Node](https://nodejs.org) (>= 26.0.0)
- [TypeScript](https://www.typescriptlang.org/)
- [Discordjs](https://discord.js.org/)
- [Prisma](https://www.prisma.io/) 7 + [SQLite](https://www.sqlite.org/) (`@prisma/adapter-better-sqlite3`)
- [Quickchart](https://quickchart.io/)
- [Ollama](https://ollama.com/) + [LanceDB](https://lancedb.com/) (optional `/ask` AI feature)

## Dependencies on Websites

- Current Faction Info: [EDSM](https://www.edsm.net/)
- System Faction History: [EDSM](https://www.edsm.net/) and [QuickChart](https://quickchart.io/)
- System Traffic: [EDSM](https://www.edsm.net/)
- System Death: [EDSM](https://www.edsm.net/)
- Last Tick Info: [ELITE BGS](https://elitebgs.app/bgsbot/)
- Colonization Progress: [RavenColonial](https://ravencolonial.com/)
- AI Web Search Fallback (optional): [LangSearch](https://langsearch.com/)

## Screenshots

<details>
  <summary>Show</summary>

### Screenshot of Team Creations

1. Platform Selection: <br>
   ![image](./screenshots/platform_selection.jpg)
2. Creating new Team:<br>
   ![image](./screenshots/create_team.png)
3. Select Game Activity:<br>
   ![image](./screenshots/game_activity_selection.png)
4. Final Team Creation Message:<br>
   ![image](./screenshots/xbox_wing_request.jpg)

### Screenshot of Team Request

1. Request Team invite:<br>
   ![image](./screenshots/team_request.png)
2. Team Request Accepted:<br>
   ![image](./screenshots/team_request_accept.png)

### Screenshot of Other Features

1. System Faction History:<br>
   ![image](./screenshots/system_faction_history.png)
2. System Traffic:<br>
   ![image](./screenshots/system_traffic.png)
3. System Death Info:<br>
![image](./screenshots/system_death_info.png)
</details>

## Configure

- Make Sure you have [Node 26+ Installed](https://nodejs.org/en/download/)
- Set `DATABASE_URL` (e.g., `export DATABASE_URL="file:./dev.db"`) and initialize the Prisma client & SQLite schema:
  ```bash
  npx prisma generate
  npx prisma migrate deploy
  ```
- Optional environment variables for `/ask` AI support:
  - `OLLAMA_HOST` (defaults to `http://localhost:11434`)
  - `OLLAMA_MODEL` (defaults to `lfm2.5`)
  - `OLLAMA_EMBED_MODEL` (defaults to `qllama/bge-small-en-v1.5`)
  - `LANGSEARCH_API_KEY` (optional web-search fallback)
  - To ingest PDFs into the local LanceDB knowledge base: `npx ts-node scripts/ingestPdf.ts <url-or-path> [doc-id]`
- [Create a Discord bot](https://discord.com/developers/applications)
- Go to Bot in Discord Developer Portal→ settings
  - Give your Bot a nice name and Picture
  - Reset Token, Enter 2FA code (if you have any)
  - Copy the Token and set your environment variable.
    - In Windows
      - Search for `Edit the system enviroment variables`
      - Select the result it would take you to System Properties.
      - Click on Environment Variables
      - Under User variables for "Your Username"-> Click New.
      - Variable Name: `LOOKING_FOR_TEAM_BOT_TOKEN` && Variable Value: `Your Bot Token`
      - Select OK → OK → OK, Restart your Terminal, CMD or IDE.
    - In Linux
      - Open your Terminal and use the command
        ```bash
        export LOOKING_FOR_TEAM_BOT_TOKEN=your_token_here
        ```
      - To make it persist add it to User's Profile
      - In Terminal
        ```bash
        nano ~/.bash_profile
        ```
      - Add the following at the end of the file
        ```bash
        export LOOKING_FOR_TEAM_BOT_TOKEN=your_token_here
        ```

- Select your bot on Discord Developer Portal→OAuth2→URL Generator
  - In scope
    - Select `bot`.
  - In Bot Permission
      - For `/wing`, grant `View Channel`, `Send Messages`, `Embed Links`, and `Read Message History` only in the channels you want the bot to use. For threads, also grant `Send Messages in Threads`.
      - The bot does not need `Manage Messages` for `/wing`. Give it to the people who should be able to close someone else's wing. Use channel permissions and Discord's command integrations to limit who can run `/wing`.
- Copy Generated URL and open it on a web browser and select Server.

## Build

- Using NPM
  ```bash
  npm ci
  npx prisma generate
  npm run typecheck
  npm run build
  ```
- Run Tests
  ```bash
  bash run-tests.sh
  ```
- When upgrading, run the additive migrations (`npx prisma migrate deploy`) on the configured SQLite database before starting the new code. Keep the database on a persistent volume: the bot removes expired wing cards on startup and checks again every minute.
- Docker
  ```bash
  docker build .
  ```

## Run dev mode

- Start using NPM
  ```bash
  npm start
  ```
- Manually
  ```bash
  ts-node index.ts
  ```

## Run production mode

- using Node
  ```bash
  node dist/index.js
  ```
- using Docker
  ```bash
  docker-compose up
  ```

# Features

- Post a team with `/wing platform:…`. **Join** requests a spot, **Requests** opens the creator's private approval queue, and **Leave** cancels a request or frees a spot. The bot tries to DM approved players with a link to the card; **Join** or **Check status** also shows their membership privately. The creator or a moderator with **Manage Messages** can close the wing. After upgrading, repost active wings: older cards cannot safely be joined or updated.
- Non-blocking `/wing` enrichments: link active `colonization_project` entries (auto-filling system & RavenColonial link), cached EDSM `System Intel` for hotspot activities, and cached `Last BGS Tick` for BGS/Powerplay/Squadron wings.
- Auto Message Delete when team expires (even after Discord's 15-minute webhook token expires).
- System Faction Info & History Chart, Traffic (with 25-field capping), Death Info, and Last Server Tick.
- System Colonization Tracking (`/colonization_add`, `/colonization_list`, `/colonization_join`, `/colonization_leave`, `/colonization_progress`, `/colonization_update`, `/colonization_remove`, `/colonization_help`) with distance sorting, RavenColonial caching, and paginated filter sessions.
- SQLite + Prisma caching for EDSM system coordinates, EDSM traffic, and RavenColonial build progress.
- Optional AI Q&A command (`/ask`) backed by Ollama, local LanceDB semantic search, and optional LangSearch web fallback.

_Checkout the [Screenshots](#screenshots) section._

# Future Plans

- Persistent storage for scheduled team-expiry timers across restarts.
- Make it available for other games without editing configuration.

# Contribution

Before contributing, please read the [common contributors guide](https://opensource.guide/) for useful information.

- If you have anything to ask, raise a issue.
- Feel like something is missing raise an issue.
- If you feel like you can help me with code, have a look at the issues section.

# Configure it for Different Game.

Change the values in [AppSetting](./utils/settings.ts)

- `GAME_NAME`: Your Game Name
- `DEFAULT_PC_GAME_VERSION` / `DEFAULT_CONSOLE_GAME_VERSION`: Default game versions.
- `INTERACTION_GAME_VERSION_CHOICES`: In case of multiple game versions.
- `BOT_HELP_COMMAND_REPLY_FIELD_VALUES`: Change it according to your game.

  **Optional**

- `BOT_WING_COMMAND_NAME`: Change the team invite command.
- Change the titles of respective channel and their channel Names.
- Comment out the API URLs if you don't need them or exclude the commands from discord server.

# Info

_EDSM, ELITE BGS and QuickChart are copyright of their respective owners_

_Elite Dangerous © 1984 - 2022 Frontier Developments Plc_
