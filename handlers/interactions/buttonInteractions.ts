import { ButtonInteraction, MessageFlags } from "discord.js";
import { AppSettings } from "../../utils/settings";
import { handleAskAiButton } from "./buttonInteractions/askAiButtons";
import dismissButton from "./buttonInteractions/dismissButton";
import deleteAcceptMessage from "./buttonInteractions/dismiss_accept_msg";
import nextColonizationList from "./buttonInteractions/nextColonizationList";
import selectColonizationProject from "./buttonInteractions/selectColonizationProject";
import handleWingButton from "./buttonInteractions/wingButtons";
import { NO_WING_MENTIONS, WING_BUTTON_PREFIX } from "./utils/wingCard";

/**
 * Handles all button interactions.
 */
async function interactionButtonHandler(
  interaction: ButtonInteraction,
): Promise<void> {
  const { customId } = interaction;
  if (customId.startsWith(WING_BUTTON_PREFIX)) {
    await handleWingButton(interaction);
    return;
  }

  switch (customId) {
    case AppSettings.BUTTON_JOIN_ID:
    case AppSettings.BUTTON_ACCEPT_REQUEST_ID:
    case AppSettings.BUTTON_REJECT_REQUEST_ID:
    case AppSettings.BUTTON_LEAVE_TEAM_ID:
      await interaction.reply({
        content: "This older wing can no longer be updated. Ask the creator to post a new one with `/wing`.",
        flags: MessageFlags.Ephemeral,
        allowedMentions: NO_WING_MENTIONS,
      });
      return;
    case AppSettings.BUTTON_DISMISS_ID:
      await dismissButton(interaction);
      return;
    case AppSettings.BUTTON_DELETE_ACCEPT_MESSAGE:
      await deleteAcceptMessage(interaction);
      return;
  }

  // Colonization project selection buttons (new `:id` format & legacy `_name` format)
  if (
    customId.startsWith(`${AppSettings.BUTTON_COLONIZATION_SELECT_PREFIX}:`) ||
    customId.startsWith(`${AppSettings.BUTTON_COLONIZATION_SELECT_PREFIX}_`)
  ) {
    await selectColonizationProject(interaction);
    return;
  }

  // Colonization list pagination buttons (new `:token:page` format & legacy `_page_{json}` format)
  if (
    customId.startsWith(`${AppSettings.BUTTON_NEXT_COLONIZATION_LIST_ID}:`) ||
    customId.startsWith(`${AppSettings.BUTTON_PREV_COLONIZATION_LIST_ID}:`) ||
    customId.startsWith(`${AppSettings.BUTTON_NEXT_COLONIZATION_LIST_ID}_`) ||
    customId.startsWith(`${AppSettings.BUTTON_PREV_COLONIZATION_LIST_ID}_`)
  ) {
    await nextColonizationList(interaction);
    return;
  }

  // `/ask` AI share, web search, and delete-shared buttons
  if (
    customId.startsWith(`${AppSettings.BUTTON_AI_SHARE_PREFIX}:`) ||
    customId.startsWith(`${AppSettings.BUTTON_AI_SEARCH_WEB_PREFIX}:`) ||
    customId.startsWith(`${AppSettings.BUTTON_AI_DELETE_SHARED_PREFIX}:`)
  ) {
    await handleAskAiButton(interaction);
    return;
  }

  const content = "This feature is not implemented yet.";
  if (interaction.replied || interaction.deferred) {
    await interaction.editReply({ content }).catch((err) => {
      console.error("When button interaction is not implemented:", err);
    });
  } else {
    await interaction
      .reply({ content, flags: MessageFlags.Ephemeral })
      .catch((err) => {
        console.error("When button interaction is not implemented:", err);
      });
  }
}

export default interactionButtonHandler;
