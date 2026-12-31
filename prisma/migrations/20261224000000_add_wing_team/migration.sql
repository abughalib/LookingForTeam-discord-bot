CREATE TABLE "WingTeam" (
    "messageId" TEXT NOT NULL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "leaderId" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "members" JSONB NOT NULL,
    "requests" JSONB NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "closedAt" DATETIME,
    "revision" INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX "WingTeam_expiresAt_idx" ON "WingTeam"("expiresAt");
