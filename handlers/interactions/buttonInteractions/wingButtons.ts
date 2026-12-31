import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  DiscordAPIError,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  RESTJSONErrorCodes,
} from "discord.js";
import { changeWing, getWing } from "../../../utils/wingStore";
import { WingAction, wingStatus } from "../../../utils/wingTeam";
import { NO_WING_MENTIONS, wingCard } from "../utils/wingCard";

type ReviewRoute = { kind: "accept" | "decline"; messageId: string; requestId: string };
type Route =
  | { kind: "join" | "leave" | "close" | "requests" }
  | ReviewRoute;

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

type WingKey = Parameters<typeof getWing>[0];

async function showRequests(interaction: ButtonInteraction, key: WingKey, outcome?: string) {
  const team = await getWing(key);
  const components: ActionRowBuilder<ButtonBuilder>[] = [];
  let content = "This wing is no longer available.";
  if (team && team.leaderId !== interaction.user.id) {
    content = "Only the wing creator can review requests.";
  } else if (team) {
    const status = wingStatus(team, new Date());
    const requester = team.requests[0];
    if (status === "CLOSED" || status === "EXPIRED") {
      content = `This wing is ${status.toLowerCase()}.`;
    } else if (!requester) {
      content = "No pending requests.";
    } else {
      content = `**${team.requests.length} pending** · <@${requester.userId}> wants to join.`;
      if (status === "FULL") content += " The wing is full.";
      components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`wing:accept:${key.messageId}:${requester.id}`)
          .setLabel("Accept").setStyle(ButtonStyle.Success).setDisabled(status === "FULL"),
        new ButtonBuilder().setCustomId(`wing:decline:${key.messageId}:${requester.id}`)
          .setLabel("Decline").setStyle(ButtonStyle.Secondary),
      ));
    }
  }
  await interaction.editReply({
    content: outcome ? `${outcome}\n\n${content}` : content,
    components,
    allowedMentions: NO_WING_MENTIONS,
  });
}

async function refreshCard(interaction: ButtonInteraction, key: WingKey) {
  const message = interaction.message.id === key.messageId
    ? interaction.message
    : await interaction.channel?.messages.fetch({ message: key.messageId, force: true });
  const embed = message?.embeds[0];
  if (!message || !embed) throw new Error("Wing card unavailable");
  // Re-render when another mutation committed while Discord was editing the card.
  for (let attempt = 0; attempt < 8; attempt++) {
    const team = await getWing(key);
    if (!team) throw new Error("Wing record unavailable");
    await message.edit(wingCard(new EmbedBuilder(embed.data), team));
    if ((await getWing(key))?.revision === team.revision) return;
  }
  throw new Error("Wing card changed repeatedly during refresh");
}

async function notifyApprovedPlayer(interaction: ButtonInteraction, key: WingKey, userId: string) {
  try {
    await interaction.client.users.send(userId, {
      content: `Your wing request was accepted! Open the [team card](https://discord.com/channels/${key.guildId}/${key.channelId}/${key.messageId}) to see who to add in-game.`,
      allowedMentions: NO_WING_MENTIONS,
    });
    return "";
  } catch (error) {
    if (!(error instanceof DiscordAPIError) ||
      (error.code !== RESTJSONErrorCodes.CannotSendMessagesToThisUser &&
        error.code !== RESTJSONErrorCodes.CannotSendMessagesToThisUserDueToHavingNoMutualGuilds)) {
      console.warn(`Could not send approval notification for wing ${key.messageId}:`, error);
    }
    return " I couldn't DM them; they can check their status on the card.";
  }
}

export default async function handleWingButton(interaction: ButtonInteraction) {
  const route = routeWingButton(interaction.customId);
  const review = route && "messageId" in route ? route : null;
  const privateReview = review && interaction.inGuild() && interaction.message.flags.has(MessageFlags.Ephemeral);
  if (privateReview) {
    await interaction.deferUpdate();
  } else {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  }
  const reply = (content: string) => interaction.editReply({ content, allowedMentions: NO_WING_MENTIONS });
  if (!route || !interaction.inGuild() || (review && !privateReview)) {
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
    await showRequests(interaction, key);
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
  let outcome = result.message;
  if (result.redraw) {
    try {
      await refreshCard(interaction, key);
    } catch (error) {
      console.error(`Could not refresh wing ${key.messageId}:`, error);
      outcome += " The channel card could not be refreshed.";
    }
  }
  if ("approvedUser" in result && result.approvedUser) {
    outcome += await notifyApprovedPlayer(interaction, key, result.approvedUser);
  }
  if (privateReview) {
    await showRequests(interaction, key, outcome);
  } else {
    await reply(outcome);
  }
}
