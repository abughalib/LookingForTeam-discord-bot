import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  MessageFlags,
} from "discord.js";
import { findWingField, parseMentionUserIds } from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Handles the "Join Team" button on a `/wing` embed.
 */
async function joinButton(interaction: ButtonInteraction): Promise<void> {
  const metadata = interaction.message.interactionMetadata;
  if (!metadata) {
    await interaction
      .reply({
        content:
          "This team post has expired or could not be found. Please ask the leader to post a new one.",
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
        content:
          "You're already the leader of this team! Wait for other players to click **Join Team**.",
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
        content:
          "Couldn't read this team post. Please ask the leader to post a new one.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When wing embed fields are missing:", error);
      });
    return;
  }

  const spotsField = findWingField(
    fields,
    AppSettings.WING_FIELD_SPOTS,
    AppSettings.LEGACY_WING_FIELD_SPOTS,
  );
  const joinedField = findWingField(fields, AppSettings.WING_FIELD_PLAYERS_JOINED);

  const spots = spotsField ? parseInt(spotsField.value, 10) : 0;
  const joinedPlayersValue = joinedField?.value ?? "";

  const joinedUserIds = parseMentionUserIds(joinedPlayersValue);
  if (joinedUserIds.includes(interaction.user.id)) {
    await interaction
      .reply({
        content: "You're already on this team!",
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
        content: "Sorry, this team is full right now.",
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
      content: `Hey ${leaderUser}, ${interaction.user} would like to join your team!`,
      components: [buttons],
    })
    .catch((error) => {
      console.error("When requesting for team invite:", error);
    });

  deleteInteraction(interaction, AppSettings.DEFAULT_REQUEST_TEAM_TIMEOUT);
}

export default joinButton;
