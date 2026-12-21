import {
  APIEmbedField,
  ButtonInteraction,
  MessageFlags,
} from "discord.js";
import { cloneWingEmbed } from "../../../utils/embedUtils";
import { parseMentionUserIds } from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";

/**
 * Removes a non-leader user from a team and increments available spots.
 */
async function leaveTeam(interaction: ButtonInteraction): Promise<void> {
  await interaction
    .deferReply({ flags: MessageFlags.Ephemeral })
    .catch((error) => {
      console.error("Error deferring leaveTeam reply:", error);
    });

  const metadata = interaction.message.interactionMetadata;
  if (!metadata) {
    await interaction
      .editReply({ content: "Original team metadata not found." })
      .catch((error) => console.error(error));
    return;
  }

  const leaderId = metadata.user.id;
  if (interaction.user.id === leaderId) {
    await interaction
      .editReply({
        content:
          "You created this team. To remove it, please use the `Delete` button.",
      })
      .catch((error) => console.error(error));
    return;
  }

  const originalEmbed = interaction.message.embeds[0];
  const fields = originalEmbed?.data.fields;
  if (!originalEmbed || !fields) {
    await interaction
      .editReply({ content: "Original message fields not found." })
      .catch((error) => console.error(error));
    return;
  }

  const joinedField = fields.find(
    (f) => f.name === AppSettings.WING_FIELD_PLAYERS_JOINED,
  );
  const currentPlayerIds = joinedField
    ? parseMentionUserIds(joinedField.value)
    : [];

  if (!currentPlayerIds.includes(interaction.user.id)) {
    await interaction
      .editReply({ content: "You're not in the Team." })
      .catch((error) => console.error(error));
    return;
  }

  const updatedPlayerIds = currentPlayerIds.filter(
    (id) => id !== interaction.user.id,
  );
  const updatedPlayersValue =
    updatedPlayerIds.length > 0
      ? updatedPlayerIds.map((id) => `<@${id}>`).join("\n")
      : "None";

  const newFields: APIEmbedField[] = fields.map((field) => {
    if (field.name === AppSettings.WING_FIELD_SPOTS) {
      const currentSpots = parseInt(field.value, 10);
      const nextSpots = Number.isFinite(currentSpots) ? currentSpots + 1 : 1;
      return { ...field, value: String(nextSpots) };
    }
    if (field.name === AppSettings.WING_FIELD_PLAYERS_JOINED) {
      return { ...field, value: updatedPlayersValue };
    }
    return { ...field };
  });

  const updatedEmbed = cloneWingEmbed(originalEmbed, newFields);

  await interaction.message
    .edit({ embeds: [updatedEmbed] })
    .catch((error) => {
      console.error("Failed to edit wing message on leave:", error);
    });

  await interaction
    .editReply({ content: "You left the Team." })
    .catch((error) => {
      console.error("Failed to edit leaveTeam reply:", error);
    });
}

export default leaveTeam;
