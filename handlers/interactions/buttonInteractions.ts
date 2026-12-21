import { ButtonInteraction, MessageFlags } from "discord.js";
import { AppSettings } from "../../utils/settings";
import acceptOrReject from "./buttonInteractions/acceptReject";
import dismissButton from "./buttonInteractions/dismissButton";
import deleteAcceptMessage from "./buttonInteractions/dismiss_accept_msg";
import joinButton from "./buttonInteractions/joinTeam";
import leaveTeam from "./buttonInteractions/leaveTeam";
import nextColonizationList from "./buttonInteractions/nextColonizationList";
import selectColonizationProject from "./buttonInteractions/selectColonizationProject";

/**
 * Handles all button interactions.
 */
async function interactionButtonHandler(
  interaction: ButtonInteraction,
): Promise<void> {
  const { customId } = interaction;

  switch (customId) {
    case AppSettings.BUTTON_JOIN_ID:
      await joinButton(interaction);
      return;
    case AppSettings.BUTTON_ACCEPT_REQUEST_ID:
    case AppSettings.BUTTON_REJECT_REQUEST_ID:
      await acceptOrReject(interaction);
      return;
    case AppSettings.BUTTON_LEAVE_TEAM_ID:
      await leaveTeam(interaction);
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
