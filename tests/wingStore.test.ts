import { randomUUID } from "node:crypto";
import { DiscordAPIError, RESTJSONErrorCodes } from "discord.js";
import { cleanExpiredWingCards } from "../handlers/wingCleanup";
import { disconnectDatabase, prisma } from "../utils/database";
import { changeWing, createWing, getWing } from "../utils/wingStore";
import { wingStatus } from "../utils/wingTeam";

const keys: string[] = [];

async function newWing(expiresAt = new Date(Date.now() + 60_000)) {
  const key = { guildId: "guild", channelId: "channel", messageId: randomUUID() };
  keys.push(key.messageId);
  await createWing(key, "leader", 2, expiresAt);
  return key;
}

afterAll(async () => {
  try {
    await prisma.wingTeam.deleteMany({ where: { messageId: { in: keys } } });
  } finally {
    await disconnectDatabase();
  }
});

it("deduplicates requests and protects the last seat during concurrent approvals", async () => {
  const key = await newWing();
  await Promise.all([
    changeWing(key, { kind: "join", actor: "first", requestId: "one" }),
    changeWing(key, { kind: "join", actor: "first", requestId: "duplicate" }),
    changeWing(key, { kind: "join", actor: "second", requestId: "two" }),
  ]);
  const open = await getWing(key);
  if (!open) throw new Error("Missing wing after creation");
  expect(open.requests.map(({ userId }) => userId).sort()).toEqual(["first", "second"]);
  expect(wingStatus(open, new Date())).toBe("OPEN");

  const results = await Promise.all(open.requests.map(({ id }) =>
    changeWing(key, { kind: "accept", actor: "leader", requestId: id })));
  expect(results.filter(({ redraw }) => redraw)).toHaveLength(1);
  const full = await getWing(key);
  if (!full) throw new Error("Missing wing after approvals");
  expect(wingStatus(full, new Date())).toBe("FULL");
  expect(full.members).toHaveLength(1);
  const [member] = full.members;
  expect(await changeWing(key, { kind: "join", actor: member, requestId: "again" }))
    .toMatchObject({ redraw: false, message: expect.stringContaining("You're on") });
  await changeWing(key, { kind: "leave", actor: member });
  const reopened = await getWing(key);
  if (!reopened) throw new Error("Missing wing after member left");
  expect(wingStatus(reopened, new Date())).toBe("OPEN");
});

it("rejects stale approvals, foreign channels, and unauthorized actors", async () => {
  const key = await newWing();
  await changeWing(key, { kind: "join", actor: "player", requestId: "old" });
  await changeWing(key, { kind: "leave", actor: "player" });
  await changeWing(key, { kind: "join", actor: "player", requestId: "new" });

  expect(await getWing({ ...key, channelId: "elsewhere" })).toBeNull();
  expect(await changeWing(key, { kind: "accept", actor: "leader", requestId: "old" }))
    .toMatchObject({ redraw: false, message: expect.stringContaining("no longer pending") });
  expect(await changeWing(key, { kind: "accept", actor: "stranger", requestId: "new" }))
    .toMatchObject({ redraw: false, message: expect.stringContaining("Only the wing creator") });
  expect(await changeWing(key, { kind: "close", actor: "stranger", canModerate: false }))
    .toMatchObject({ redraw: false, message: expect.stringContaining("moderator") });
  await changeWing(key, { kind: "close", actor: "moderator", canModerate: true });
  const closed = await getWing(key);
  if (!closed) throw new Error("Missing closed wing");
  expect(wingStatus(closed, new Date())).toBe("CLOSED");
  expect(await changeWing(key, { kind: "join", actor: "player", requestId: "late" }))
    .toMatchObject({ redraw: false, message: "This wing is closed." });
});

it("rejects mutations at the persisted deadline without a Discord cleanup job", async () => {
  const key = await newWing(new Date());
  const expired = await getWing(key);
  if (!expired) throw new Error("Missing expired wing");
  expect(wingStatus(expired, new Date())).toBe("EXPIRED");
  expect(await changeWing(key, { kind: "join", actor: "late", requestId: "late" }))
    .toMatchObject({ redraw: false, message: "This wing is expired." });
});

it("cleans expired cards from SQLite and retries permissions failures without blocking other cards", async () => {
  const overdue = new Date(Date.now() - 10_000);
  const blocked = await newWing(overdue);
  const gone = await newWing(overdue);
  const active = await newWing();
  const discordError = (code: RESTJSONErrorCodes, status: number) =>
    new DiscordAPIError({ code, message: "Test cleanup failure" }, code, status, "DELETE", "test", {});
  const deleteCard = jest.fn(async (_channelId: string, messageId: string) => {
    if (messageId === blocked.messageId) throw discordError(RESTJSONErrorCodes.MissingAccess, 403);
    if (messageId === gone.messageId) throw discordError(RESTJSONErrorCodes.UnknownMessage, 404);
  });

  await cleanExpiredWingCards(deleteCard, new Date());
  expect(deleteCard).not.toHaveBeenCalledWith(active.channelId, active.messageId);
  expect(await getWing(active)).not.toBeNull();
  expect(await getWing(gone)).toBeNull();
  expect(await getWing(blocked)).not.toBeNull();

  deleteCard.mockResolvedValue(undefined);
  await cleanExpiredWingCards(deleteCard, new Date());
  expect(await getWing(blocked)).toBeNull();
});
