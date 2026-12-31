# LFT implementation handoff

Scope: `/wing` on `feature/cleanup`. Creator approval remains required. No push, production database changes, secret changes, or new dependencies.

## Before vs. after

| Journey | Before | After |
|---|---|---|
| Discover → create | `/wing` needed a platform; the first response was public, including validation errors. | Still one required choice. Duration/schedule defaults, activity autocomplete and optional game intel remain. Only the card is published; its link or the error is private. |
| Join → connect | Join posted a public ping and approval posted another response. Simultaneous edits could lose a player. | Join enters a private approval flow. The creator opens **Requests** once and can process each request in turn. Approval updates the roster, attempts a private DM with the card link, and is also discoverable via **Join** or **Check status**. |
| Leave → reopen | Leave rewrote the roster and free slots from the embed. | **Leave** cancels a pending request or releases a roster slot. The database enforces capacity, duplicate checks and authorization. |
| Close → expire | Creator deletion or an in-memory timer; restarting could leave stale cards actionable. | Creator or moderator closes the card. Inactive controls are removed, and expiry is enforced in SQLite even if Discord has not been updated. Startup and periodic cleanup remove ended cards. |

## Implemented

| Roadmap | Local commit | Files and outcome |
|---|---|---|
| P0-1, P0-2 | `20bd5d8` | [Migration](../../prisma/migrations/20261224000000_add_wing_team/migration.sql), [wingStore.ts](../../utils/wingStore.ts), [wingTeam.ts](../../utils/wingTeam.ts), [wingInteraction.ts](../../handlers/interactions/commandInteractions/wingInteraction.ts), [wingButtons.ts](../../handlers/interactions/buttonInteractions/wingButtons.ts): persisted, revision-checked mutations; scoped IDs, early deferrals, private feedback, and explicit mention suppression. Old join/leave/approval controls fail safely. |
| P1-1 | `508ddd3` | [index.ts](../../index.ts), [wingCleanup.ts](../../handlers/wingCleanup.ts), [README.md](../../README.md): immediate and minute-based cleanup, retry on permission failure, least-privilege setup, and safe handling of missing cards/channels. |
| P1-2 | `3b85fe4` | [wingCard.ts](../../handlers/interactions/utils/wingCard.ts), [wingCard.test.ts](../../tests/wingCard.test.ts): occupied/total slots, `OPEN`/`FULL`/`CLOSED`/`EXPIRED`, native timestamps, re-rendering and payload budgets. Full cards offer **Check status** instead of **Join**. |
| P1-3 | `589712e` | [wingButtons.ts](../../handlers/interactions/buttonInteractions/wingButtons.ts), [helpReply.ts](../../handlers/interactions/commandInteractions/helpReply.ts), [wingButtons.test.ts](../../tests/wingButtons.test.ts): private inbox that advances on review, optional DM delivery (not required to join), and private stale/error recovery. |

## Validation

| Command | Outcome |
|---|---|
| `node_modules/.bin/prisma generate` and `node_modules/.bin/prisma validate` | Client generated; schema valid. |
| `npm run typecheck` | Passed before each code commit; runs `tsc --noEmit` for the application and tests. |
| `npm run lint --if-present` | No lint script or project linter configured; no linter ran. |
| `npm run build` and `git diff --check` | Passed before each code commit. |
| `DATABASE_URL="file:$tmp/test.db" node_modules/.bin/prisma migrate deploy` | All nine migrations applied to a newly created disposable database. No production/workspace database was migrated. |
| `TEST_DATABASE_URL="file:$tmp/test.db" npm test -- --runInBand` | **130 tests passed across 18 suites**. Includes simultaneous approvals, duplicate requests, stale controls, authorization, reopening, expiry cleanup, Discord acknowledgement failures and unavailable DMs. `$tmp` was created with `mktemp -d` and cleaned up. |
| `TEST_DATABASE_URL="file:$tmp/test.db" npm test -- --runInBand wingStore` and `npm test -- --runInBand wingCard wingHelpers` | Focused slices passed (4 and 12 tests). Running the unit selector without migrating its database first failed in the pre-existing cache suite; the migrated full suite passed. |

Checks ran on Node 24.14.1 with installed discord.js 14.28.1. Node 26 deployment, global command propagation, permission and DM behavior over the live Discord API, and real-device timing were not verified.

## Manual Discord QA

- On a test server running Node 26, apply the migrations, start the bot against persistent SQLite, and verify `/wing` is registered only in server contexts. Time a first-time PC post on mobile: one platform choice should be enough to post within 30 seconds; verify the default one-hour expiry.
- Schedule a console wing and test defaults, activity suggestions and an unsupported PC-only activity. Test long notes containing `@everyone`, `@here`, and a role mention; verify no notification. Invalid duration should stay private and publish no card.
- Create a one-open-slot card. Request the same spot twice and have two players request concurrently. From two leader inboxes approve different players at once; verify exactly one joins, the full card shows **Check status**, and **Leave** returns it to `OPEN`.
- Cancel and re-request while an old inbox is open; verify old **Accept** does not approve the new request. Try **Requests** and **Close** as a non-creator, then close as a moderator with channel-level **Manage Messages**.
- Approve one player with open DMs and another with closed DMs. Verify the first gets a link, the second can check membership privately, and neither case adds a public approval post.
- Restart before a scheduled expiry, then restart again after an expiry missed while offline. Verify old buttons cannot mutate state and ended cards are removed. Delete a card manually; temporarily remove the bot's channel access and restore it to test cleanup retries. Run `/wing` in a channel missing **Embed Links** and verify private setup guidance.

## Deferred and remaining risks

- No browse/filter command, bump, or auto-created squad thread. Discovery still relies on `/wing` and the recruitment channel.
- Repost active legacy wings after rollout. Legacy cards cannot be safely adopted into the new roster or cleanup job; creators can still use their original **Delete** button.
- The database is authoritative, but Discord may temporarily show an older card if an edit fails. An expired post can remain visible until the next successful sweep; it still rejects actions at its stored deadline.
- Discord autocomplete has no defer response. The optional colonization-project suggestion still uses local SQLite directly; unrelated commands and their timeouts are outside the wing changes.
