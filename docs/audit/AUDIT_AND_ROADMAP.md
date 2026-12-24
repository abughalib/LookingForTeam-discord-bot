# LFT audit and roadmap

Baseline: `feature/cleanup` at `a78dd49`. Line references below describe that revision. UX findings are from source review, not live Discord timing or device tests.

## Architecture & current state

| Area | Verified behavior |
|---|---|
| Runtime | [package.json:6](../../package.json#L6) defines build, type-check and Jest, but no linter. [tsconfig.json:79](../../tsconfig.json#L79) enables strict TypeScript. Installed discord.js is 14.28.1; this workspace runs Node 24.14.1, below the declared Node 26 minimum. |
| Startup | [index.ts:6](../../index.ts#L6) checks the token, connects Discord, registers global commands on ready and disconnects Prisma on shutdown. [handlers/commands.ts:515](../../handlers/commands.ts#L515) logs registration failures. |
| Routing | [handlers/interactions.ts:9](../../handlers/interactions.ts#L9) dispatches commands, buttons and autocomplete centrally; `/wing` has no modal/select/collector dependency. [handlers/interactions/buttonInteractions.ts:19](../../handlers/interactions/buttonInteractions.ts#L19) routes static IDs; the post, not a persisted team ID, supplies state. |
| Creation | [handlers/commands.ts:34](../../handlers/commands.ts#L34) requires only platform, with optional autocomplete and scheduling. [wingInteraction.ts:118](../../handlers/interactions/commandInteractions/wingInteraction.ts#L118) defaults to starting now and playing for one hour. [wingInteraction.ts:200](../../handlers/interactions/commandInteractions/wingInteraction.ts#L200) adds optional game intel. |
| State and setup | [prisma/schema.prisma:9](../../prisma/schema.prisma#L9) has colonization/cache models but no wing roster or expiry. [utils/database.ts:12](../../utils/database.ts#L12) uses `DATABASE_URL` with a local SQLite fallback. [README.md:83](../../README.md#L83) describes schema setup and Discord invite permissions. |
| Validation | [jest.config.js:1](../../jest.config.js#L1) uses Jest/ts-jest. [tests/wingHelpers.test.ts](../../tests/wingHelpers.test.ts) covers formatting and input helpers, not team mutations. [tests/setup.ts:8](../../tests/setup.ts#L8) points integration tests at a relative `test.db`; run them from an isolated working directory. |

## UX friction & reliability risks

| Issue | Evidence | Persona impact | Severity |
|---|---|---|---|
| Roster edits race: two approvals (or approval and leave) can overwrite each other; no atomic capacity check. | [acceptReject.ts:114](../../handlers/interactions/buttonInteractions/acceptReject.ts#L114), [leaveTeam.ts:68](../../handlers/interactions/buttonInteractions/leaveTeam.ts#L68) | Gamer: can receive confirmation without actually having the slot. | P0-1 |
| Expiry is only a deletion timer; old controls can still mutate a team after a restart. | [wingInteraction.ts:324](../../handlers/interactions/commandInteractions/wingInteraction.ts#L324), [deleteInteractions.ts:29](../../handlers/interactions/utils/deleteInteractions.ts#L29) | Gamer: can interact with an ended session. Admin: obsolete posts accumulate. | P0-1 / P1-1 |
| `/wing` may fetch a member before acknowledging; approval fetches a Discord message first. Failed deferrals may still run handlers. | [commandInteraction.ts:58](../../handlers/interactions/commandInteraction.ts#L58), [memberResolver.ts:85](../../utils/memberResolver.ts#L85), [acceptReject.ts:34](../../handlers/interactions/buttonInteractions/acceptReject.ts#L34), [leaveTeam.ts:14](../../handlers/interactions/buttonInteractions/leaveTeam.ts#L14) | New user/gamer: Discord can show “interaction failed” despite side effects. | P0-2 |
| Public replies interpolate user-entered durations and locations; repeated request clicks send public user pings. Fields are bounded individually, not against the 6,000-character embed budget. | [wingInteraction.ts:137](../../handlers/interactions/commandInteractions/wingInteraction.ts#L137), [acceptReject.ts:159](../../handlers/interactions/buttonInteractions/acceptReject.ts#L159), [joinTeam.ts:104](../../handlers/interactions/buttonInteractions/joinTeam.ts#L104), [embeded_message.ts:33](../../handlers/embeded_message.ts#L33) | Admin: avoidable pings/noise; gamer: oversized cards can fail to post. | P0-2 |
| Cards show open spots but not roster capacity or state; all buttons stay visible and enabled. | [wingInteraction.ts:235](../../handlers/interactions/commandInteractions/wingInteraction.ts#L235), [createButtons.ts:25](../../handlers/interactions/utils/createButtons.ts#L25) | New user/mobile gamer: must scan the card and try an action to find out if it works. | P1-2 |
| Joining requires a player tap and leader approval; the request and outcome take additional channel messages. No bump or active-team picker is registered. | [joinTeam.ts:93](../../handlers/interactions/buttonInteractions/joinTeam.ts#L93), [acceptReject.ts:154](../../handlers/interactions/buttonInteractions/acceptReject.ts#L154), [commands.ts:34](../../handlers/commands.ts#L34) | Gamer: waits for another player; admin sees extra posts. Leave is one tap; creation is slash command + platform choice + submit. | P1-3 / P2 |
| Setup lists broad permissions, and team deletion is creator-only in the bot UI. | [README.md:124](../../README.md#L124), [dismissButton.ts:22](../../handlers/interactions/buttonInteractions/dismissButton.ts#L22) | Admin: least-privilege setup and moderation are not obvious. | P1-1 |

## Prioritized roadmap

| Priority | Slice and acceptance |
|---|---|
| P0-2 | Acknowledge before REST/storage and abort on failed acknowledgement. Keep wing feedback private, suppress all unsolicited mentions, enforce the aggregate embed limit, and surface errors without editing a public component source. |
| P0-1 | Store message-bound roster, leader, scope and deadline. Check duplicate joins, capacity, authorization and expiry atomically; reject legacy mutation buttons safely rather than importing a guessed roster from an embed. |
| P1-1 | Reconcile expired/closed cards from persisted state after startup and periodically. Let creators or channel moderators close a team, handle deleted/inaccessible messages, and document least-privilege setup. |
| P1-2 | Render compact status and occupied/total slots; keep existing scheduling and optional game details. Show native relative timestamps, disable invalid shared actions, and leave user-specific checks server-side. |
| P1-3 | Keep leader approval required. Use a private leader inbox and private join status, without depending on DMs. Keep the existing required platform choice to avoid posting incompatible teams accidentally. |
| P2/P3 | Consider a channel-scoped `/wings` filter, creator bump with cooldown, and optional squad threads. Defer: no evidence that these are needed before reliable cards; bump/threads add channel noise and permissions. |

**Journey target:** `/wing` or a channel card → select platform and optionally activity → Join/Leave on the card → contact the creator in-game → card closes or expires without a new channel message. Static review cannot verify the 30-second onboarding goal; test it in Discord on mobile and desktop. No new collector, modal, DM dependency or privileged gateway intent is needed. Use guild-scoped message identity, short component IDs, private acknowledgements and restricted mention parsing in discord.js 14.28.1.
