import { WingTeam } from "@prisma/client";
import { prisma } from "./database";
import { applyWingAction, WingAction, WingRoster } from "./wingTeam";

type WingKey = Pick<WingTeam, "messageId" | "channelId" | "guildId">;
type WingRecord = WingKey & WingRoster & Pick<WingTeam, "revision">;

function readRoster(record: WingTeam): WingRecord {
  const { members, requests } = record;
  if (!Array.isArray(members) || !members.every((id) => typeof id === "string") || !Array.isArray(requests)) {
    throw new Error(`Invalid roster data for wing ${record.messageId}`);
  }
  const parsedRequests = requests.map((request) => {
    if (request && typeof request === "object" && !Array.isArray(request)
      && typeof request.id === "string" && typeof request.userId === "string") {
      return { id: request.id, userId: request.userId };
    }
    throw new Error(`Invalid request data for wing ${record.messageId}`);
  });
  return { ...record, members, requests: parsedRequests };
}

export async function createWing(key: WingKey, leaderId: string, capacity: number, expiresAt: Date) {
  return readRoster(await prisma.wingTeam.create({
    data: { ...key, leaderId, capacity, expiresAt, members: [], requests: [] },
  }));
}

export async function getWing(key: WingKey) {
  const record = await prisma.wingTeam.findUnique({ where: key });
  return record && readRoster(record);
}

export async function changeWing(key: WingKey, action: WingAction) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const team = await getWing(key);
    if (!team) return { redraw: false, message: "This wing is no longer available. Ask the creator to post a new one." };

    const result = applyWingAction(team, action, new Date());
    if (!result.changed) return { redraw: false, message: result.message };

    const { members, requests, closedAt } = result.roster;
    const updated = await prisma.wingTeam.updateMany({
      where: { ...key, revision: team.revision, expiresAt: { gt: new Date() } },
      data: { members, requests, closedAt, revision: { increment: 1 } },
    });
    if (updated.count) return result;
  }
  throw new Error(`Concurrent updates prevented saving wing ${key.messageId}`);
}

export function getExpiredWings(now: Date) {
  return prisma.wingTeam.findMany({
    where: { expiresAt: { lte: now } },
    select: { messageId: true, guildId: true, channelId: true },
    orderBy: { expiresAt: "asc" },
  });
}

export async function forgetExpiredWing(key: WingKey, now: Date) {
  await prisma.wingTeam.deleteMany({ where: { ...key, expiresAt: { lte: now } } });
}
