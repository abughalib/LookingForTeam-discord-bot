import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";
import { AppSettings } from "../../../utils/settings";
import { WingRoster, wingStatus } from "../../../utils/wingTeam";

export const NO_WING_MENTIONS = { parse: [] };
export const WING_BUTTON_PREFIX = "wing:";

export function wingCard(embed: EmbedBuilder, team: WingRoster) {
  const status = wingStatus(team, new Date());
  const terminal = status === "CLOSED" || status === "EXPIRED";
  const fields = (embed.data.fields ?? []).filter(({ name }) =>
    name !== AppSettings.WING_FIELD_SPOTS && name !== AppSettings.WING_FIELD_PLAYERS_JOINED,
  );
  embed.setFields(
    { name: AppSettings.WING_FIELD_SPOTS, value: `${team.capacity - 1 - team.members.length} • ${status}` },
    ...fields,
    {
      name: AppSettings.WING_FIELD_PLAYERS_JOINED,
      value: [team.leaderId, ...team.members].map((id) => `<@${id}>`).join(" "),
    },
  );

  const components = terminal ? [] : [new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("wing:join").setLabel("Join").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("wing:leave").setLabel("Leave").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("wing:requests")
      .setLabel(team.requests.length ? `Requests (${team.requests.length})` : "Requests")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("wing:close").setLabel("Close").setStyle(ButtonStyle.Danger),
  )];
  return { embeds: [embed], components, allowedMentions: NO_WING_MENTIONS };
}
