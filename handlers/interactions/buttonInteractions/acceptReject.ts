import {
  APIEmbedField,
  ButtonInteraction,
  Message,
  MessageFlags,
} from "discord.js";
import { cloneWingEmbed } from "../../../utils/embedUtils";
import { findWingField, parseMentionUserIds } from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";
import CreateButtons from "../utils/createButtons";
import deleteInteraction from "../utils/deleteInteractions";
import deleteMessage from "../utils/deleteMessage";
import getMessageByID from "./manageMessages";

/**
 * Accepts or rejects a user's Team Request.
 * Accept is only accessible to the Team Leader.
 * Reject/Cancel is accessible to the Team Leader and the requester.
 */
async function acceptOrReject(interaction: ButtonInteraction): Promise<void> {
  const messageId = interaction.message.reference?.messageId;
  if (!messageId) {
    await interaction
      .reply({
        content: "Original Message not Found.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("When message reference is missing:", error);
      });
    return;
  }

  const originalMessage: Message | null = await getMessageByID(
    interaction,
    messageId,
  );
  if (!originalMessage || !originalMessage.interactionMetadata) {
    await interaction
      .reply({
        content: "The original team post was deleted or has already ended.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("Original wing message not found:", error);
      });
    return;
  }

  const leaderId = originalMessage.interactionMetadata.user.id;
  const requesterUser = Array.from(
    interaction.message.mentions.users.values(),
  ).find((user) => user.id !== leaderId);

  if (!requesterUser) {
    await interaction
      .reply({
        content: "Could not identify the player who asked to join.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("Requester mention missing:", error);
      });
    return;
  }

  if (interaction.customId === AppSettings.BUTTON_ACCEPT_REQUEST_ID) {
    if (interaction.user.id !== leaderId) {
      await interaction
        .reply({
          flags: MessageFlags.Ephemeral,
          content: "Only the team leader can accept join requests.",
        })
        .catch((error) => {
          console.error("When non-leader clicks accept:", error);
        });
      return;
    }

    const originalEmbed = originalMessage.embeds[0];
    const fields = originalEmbed?.data.fields;
    if (!originalEmbed || !fields) {
      await interaction
        .reply({
          content: "Couldn't read the original team post.",
          flags: MessageFlags.Ephemeral,
        })
        .catch((error) => {
          console.error("Missing original wing embed fields:", error);
        });
      return;
    }

    await interaction.deferReply().catch((error) => {
      console.error("Error deferring accept reply:", error);
    });

    const spotsField = findWingField(
      fields,
      AppSettings.WING_FIELD_SPOTS,
      AppSettings.LEGACY_WING_FIELD_SPOTS,
    );
    const joinedField = findWingField(
      fields,
      AppSettings.WING_FIELD_PLAYERS_JOINED,
    );
    const locationField = findWingField(
      fields,
      AppSettings.WING_FIELD_LOCATION,
      AppSettings.LEGACY_WING_FIELD_LOCATION,
    );
    const gameModeField = findWingField(fields, AppSettings.WING_FIELD_GAME_MODE);

    const currentSpots = spotsField ? parseInt(spotsField.value, 10) : 0;
    const joinedIds = joinedField ? parseMentionUserIds(joinedField.value) : [];

    if (joinedIds.includes(requesterUser.id)) {
      await interaction
        .editReply({
          content: `<@${requesterUser.id}> is already on the team.`,
        })
        .catch((error) => console.error(error));
      await deleteMessage(interaction.message);
      deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
      return;
    }

    if (!Number.isFinite(currentSpots) || currentSpots <= 0) {
      await interaction
        .editReply({
          content: "Sorry, this team is already full.",
        })
        .catch((error) => console.error(error));
      await deleteMessage(interaction.message);
      deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
      return;
    }

    const newFields: APIEmbedField[] = fields.map((field) => {
      if (field === spotsField) {
        return { ...field, value: String(currentSpots - 1) };
      }
      if (field === joinedField) {
        const existingValue =
          field.value && field.value !== "None" ? `${field.value}\n` : "";
        return { ...field, value: `${existingValue}<@${requesterUser.id}>` };
      }
      return { ...field };
    });

    const updatedEmbed = cloneWingEmbed(originalEmbed, newFields);
    await originalMessage.edit({ embeds: [updatedEmbed] });

    const dismissButton = new CreateButtons().createDismissButton(
      AppSettings.BUTTON_DELETE_ACCEPT_MESSAGE,
      AppSettings.BUTTON_DELETE_ACCEPT_MESSAGE_LABEL,
    );

    const locationNote = locationField?.value
      ? `\n**Location:** ${locationField.value}`
      : "";
    const modeNote = gameModeField?.value
      ? ` • **Mode:** ${gameModeField.value}`
      : "";

    await interaction
      .editReply({
        content:
          `<@${requesterUser.id}>, you're in! 🎉\n` +
          `Add <@${leaderId}> as a friend in-game to wing up.${locationNote}${modeNote}`,
        components: [dismissButton],
      })
      .catch((error) => {
        console.error("Failed to edit accept reply:", error);
      });

    await deleteMessage(interaction.message);
    deleteInteraction(interaction, AppSettings.HELP_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  if (interaction.customId === AppSettings.BUTTON_REJECT_REQUEST_ID) {
    await interaction
      .deferReply({ flags: MessageFlags.Ephemeral })
      .catch((error) => {
        console.error("Error deferring reject reply:", error);
      });

    if (
      interaction.user.id === leaderId ||
      interaction.user.id === requesterUser.id
    ) {
      await interaction
        .editReply({ content: "Request cancelled." })
        .catch((error) => {
          console.error("Reject request reply failed:", error);
        });
      await deleteMessage(interaction.message);
      deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    } else {
      await interaction
        .editReply({
          content:
            "Only the team leader or the player who asked to join can cancel this request.",
        })
        .catch((error) => {
          console.error("Reject request by non-listed user:", error);
        });
    }
  }
}

export default acceptOrReject;
