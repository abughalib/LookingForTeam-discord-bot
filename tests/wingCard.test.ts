import { EmbedBuilder } from "discord.js";
import { wingCard } from "../handlers/interactions/utils/wingCard";
import { WingRoster } from "../utils/wingTeam";

const now = new Date("2026-12-24T12:00:00Z");
const roster: WingRoster = {
  leaderId: "100000000000000000",
  capacity: 2,
  members: [],
  requests: [],
  expiresAt: new Date("2026-12-24T13:00:00Z"),
  closedAt: null,
};

it("keeps the card readable and actionable as a wing fills and expires", () => {
  const embed = new EmbedBuilder().setTitle("Elite Dangerous").setTimestamp(now);
  expect(wingCard(embed, roster, now).components[0].toJSON().components[0]).toMatchObject({ label: "Join" });
  const filled = { ...roster, members: ["200000000000000000"] };
  const full = wingCard(embed, filled, now);
  expect(full.components[0].toJSON().components[0]).toMatchObject({ label: "Check status" });
  expect(full.embeds[0].toJSON().fields).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: "Status", value: "FULL · 2/2 slots" }),
    expect.objectContaining({ name: "Creator", value: "<@100000000000000000>" }),
    expect.objectContaining({ name: "Posted / Expires", value: "<t:1798113600:R> / <t:1798117200:R>" }),
  ]));
  const expired = wingCard(embed, filled, roster.expiresAt);
  expect(expired.components).toEqual([]);
  expect(expired.embeds[0].data.fields?.filter(({ name }) => name === "Status"))
    .toEqual([expect.objectContaining({ value: "EXPIRED · 2/2 slots" })]);
});

it("fits the aggregate embed and custom ID limits even with long details", () => {
  const embed = new EmbedBuilder().setTitle("Elite Dangerous").addFields(
    Array.from({ length: 20 }, (_, i) => ({ name: `Detail ${i}`, value: "x".repeat(1024) })),
  );
  const payload = wingCard(embed, roster, now);
  const json = payload.embeds[0].toJSON();
  expect(payload.embeds[0].length).toBeLessThanOrEqual(6000);
  expect(json.fields?.find(({ name }) => name === "Detail 0")?.value).toHaveLength(1024);
  expect(payload.components[0].components.map((button) => button.data))
    .toEqual(expect.arrayContaining([expect.objectContaining({ custom_id: "wing:join" })]));
  expect(payload.components[0].components.every((button) =>
    "custom_id" in button.data && button.data.custom_id !== undefined && button.data.custom_id.length <= 100,
  )).toBe(true);
  expect(payload.allowedMentions.parse).toEqual([]);
});
