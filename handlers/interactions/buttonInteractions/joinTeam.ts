import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  MessageFlags,
} from "discord.js";
import { parseMentionUserIds } from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Handles the "Request Team Invite" button on a `/wing` embed.
 */
async function joinButton(interaction: ButtonInteraction): Promise<void> {
  const metadata = interaction.message.interactionMetadata;
  if (!metadata) {
    await interaction
      .reply({
        content: "Cannot perform this action.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When interaction metadata is null:", error);
      });
    return;
  }

  const leaderUser = metadata.user;
  if (leaderUser.id === interaction.user.id) {
    await interaction
      .reply({
        content: "You want to invite yourself in?",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When author presses join button:", error);
      });
    return;
  }

  const fields = interaction.message.embeds[0]?.data.fields;
  if (!fields) {
    await interaction
      .reply({
        content: "Undefined Team Invite.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When wing embed fields are missing:", error);
      });
    return;
  }

  let spots = 0;
  let joinedPlayersValue = "";

  for (const field of fields) {
    if (field.name === AppSettings.WING_FIELD_SPOTS) {
      spots = parseInt(field.value, 10);
    } else if (field.name === AppSettings.WING_FIELD_PLAYERS_JOINED) {
      joinedPlayersValue = field.value;
    }
  }

  const joinedUserIds = parseMentionUserIds(joinedPlayersValue);
  if (joinedUserIds.includes(interaction.user.id)) {
    await interaction
      .reply({
        content: "You're already in the Team.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When user is already in the team:", error);
      });
    return;
  }

  if (!Number.isFinite(spots) || spots <= 0) {
    await interaction
      .reply({
        flags: MessageFlags.Ephemeral,
        content: "Sorry, but the team is already full.",
      })
      .catch((error) => {
        console.error("When team is full:", error);
      });
    return;
  }

  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_ACCEPT_REQUEST_ID)
      .setLabel(AppSettings.BUTTON_ACCEPT_REQUEST_LABEL)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_REJECT_REQUEST_ID)
      .setLabel(AppSettings.BUTTON_REJECT_REQUEST_LABEL)
      .setStyle(ButtonStyle.Danger),
  );

  await interaction
    .reply({
      content: `Hey ${leaderUser}, ${interaction.user} is looking for a Team Invite`,
      components: [buttons],
    })
    .catch((error) => {
      console.error("When requesting for team invite:", error);
    });

  deleteInteraction(interaction, AppSettings.DEFAULT_REQUEST_TEAM_TIMEOUT);
}

export default joinButton;
