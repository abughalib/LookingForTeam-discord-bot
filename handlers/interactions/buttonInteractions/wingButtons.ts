import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
} from "discord.js";
import { changeWing, getWing } from "../../../utils/wingStore";
import { WingAction, wingStatus } from "../../../utils/wingTeam";
import { NO_WING_MENTIONS, wingCard } from "../utils/wingCard";

type Route =
  | { kind: "join" | "leave" | "close" | "requests" }
  | { kind: "accept" | "decline"; messageId: string; requestId: string };

function routeWingButton(customId: string): Route | null {
  switch (customId) {
    case "wing:join": return { kind: "join" };
    case "wing:leave": return { kind: "leave" };
    case "wing:close": return { kind: "close" };
    case "wing:requests": return { kind: "requests" };
  }
  const match = /^wing:(accept|decline):(\d{17,20}):(\d{17,20})$/.exec(customId);
  if (!match) return null;
  return { kind: match[1] === "accept" ? "accept" : "decline", messageId: match[2], requestId: match[3] };
}

export default async function handleWingButton(interaction: ButtonInteraction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const reply = (content: string) => interaction.editReply({ content, allowedMentions: NO_WING_MENTIONS });
  const route = routeWingButton(interaction.customId);
  if (!route || !interaction.inGuild()) {
    await reply("This wing button is no longer available.");
    return;
  }

  const key = {
    messageId: "messageId" in route ? route.messageId : interaction.message.id,
    guildId: interaction.guildId,
    channelId: interaction.channelId,
  };
  const actor = interaction.user.id;
  if (route.kind === "requests") {
    const team = await getWing(key);
    if (!team || team.leaderId !== actor) {
      await reply(team ? "Only the wing creator can review requests." : "This wing is no longer available.");
      return;
    }

    const status = wingStatus(team, new Date());
    if (status === "CLOSED" || status === "EXPIRED") {
      await reply(`This wing is ${status.toLowerCase()}.`);
      return;
    }
    const requester = team.requests[0];
    if (!requester) {
      await reply("No pending requests.");
      return;
    }
    await interaction.editReply({
      content: `<@${requester.userId}> wants to join. Open Requests again to review the next player.`,
      components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`wing:accept:${key.messageId}:${requester.id}`)
          .setLabel("Accept").setStyle(ButtonStyle.Success).setDisabled(status === "FULL"),
        new ButtonBuilder().setCustomId(`wing:decline:${key.messageId}:${requester.id}`)
          .setLabel("Decline").setStyle(ButtonStyle.Secondary),
      )],
      allowedMentions: NO_WING_MENTIONS,
    });
    return;
  }

  let action: WingAction;
  switch (route.kind) {
    case "accept":
    case "decline":
      action = { kind: route.kind, requestId: route.requestId, actor };
      break;
    case "close":
      action = { kind: "close", actor, canModerate: interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages) ?? false };
      break;
    case "join":
      action = { kind: "join", actor, requestId: interaction.id };
      break;
    case "leave":
      action = { kind: "leave", actor };
      break;
  }
  const result = await changeWing(key, action);
  if (result.redraw) {
    try {
      const channel = interaction.channel;
      if (!channel) throw new Error("Wing channel unavailable");
      const message = await channel.messages.fetch(key.messageId);
      const embed = message.embeds[0];
      if (!embed) throw new Error("Wing card embed unavailable");
      // Re-render when another mutation committed while Discord was editing the card.
      for (let attempt = 0; attempt < 8; attempt++) {
        const team = await getWing(key);
        if (!team) throw new Error("Wing record unavailable");
        await message.edit(wingCard(new EmbedBuilder(embed.data), team));
        if ((await getWing(key))?.revision === team.revision) {
          break;
        }
        if (attempt === 7) throw new Error("Wing card changed repeatedly during refresh");
      }
    } catch (error) {
      console.error(`Could not refresh wing ${key.messageId}:`, error);
      await reply(`${result.message} The channel card could not be refreshed.`);
      return;
    }
  }
  await reply(result.message);
}
