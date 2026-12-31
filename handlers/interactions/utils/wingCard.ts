import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";
import { clampText } from "../../../utils/embedUtils";
import { AppSettings } from "../../../utils/settings";
import { WingRoster, wingStatus } from "../../../utils/wingTeam";

export const NO_WING_MENTIONS = { parse: [] };
export const WING_BUTTON_PREFIX = "wing:";

const LIVE_FIELDS = new Set([
  "Status", "Creator", "Crew", "Posted / Expires",
  AppSettings.WING_FIELD_SPOTS, AppSettings.WING_FIELD_PLAYERS_JOINED,
  AppSettings.BOT_WING_DURATION_FIELD_NAME,
]);

export function wingCard(embed: EmbedBuilder, team: WingRoster, now = new Date()) {
  const status = wingStatus(team, now);
  const terminal = status === "CLOSED" || status === "EXPIRED";
  const timestamp = (date: Date) => `<t:${Math.floor(date.getTime() / 1000)}:R>`;
  const posted = embed.data.timestamp ? new Date(embed.data.timestamp) : now;
  const details = (embed.data.fields ?? []).filter(({ name }) => !LIVE_FIELDS.has(name));
  embed.setFields(
    { name: "Status", value: `${status} · ${1 + team.members.length}/${team.capacity} slots`, inline: true },
    { name: "Creator", value: `<@${team.leaderId}>`, inline: true },
    {
      name: "Crew",
      value: team.members.length ? team.members.map((id) => `<@${id}>`).join(" ") : "No other players yet",
    },
    { name: "Posted / Expires", value: `${timestamp(posted)} / ${timestamp(team.expiresAt)}` },
  );
  for (const field of details) {
    const remaining = 6_000 - embed.length - field.name.length;
    if (remaining <= 3 || (embed.data.fields?.length ?? 0) >= AppSettings.MAX_EMBED_FIELDS) break;
    embed.addFields({
      ...field,
      value: clampText(field.value, Math.min(remaining, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH)),
      inline: field.value.length <= 60,
    });
  }

  const components = terminal ? [] : [new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("wing:join").setLabel(status === "FULL" ? "Check status" : "Join")
      .setStyle(status === "FULL" ? ButtonStyle.Secondary : ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("wing:leave").setLabel("Leave").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("wing:requests")
      .setLabel(team.requests.length ? `Requests (${team.requests.length})` : "Requests")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("wing:close").setLabel("Close").setStyle(ButtonStyle.Danger),
  )];
  return { embeds: [embed], components, allowedMentions: NO_WING_MENTIONS };
}
