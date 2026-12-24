import { Interaction, MessageFlags } from "discord.js";
import interactionAutocompleteHandler from "./interactions/autocompleteInteraction";
import interactionButtonHandler from "./interactions/buttonInteractions";
import interactionCommandHandler from "./interactions/commandInteraction";

/**
 * Handles all Discord interactions with a top-level error boundary.
 */
async function handleInteractions(interaction: Interaction): Promise<void> {
  try {
    if (interaction.isCommand()) {
      await interactionCommandHandler(interaction);
    } else if (interaction.isButton()) {
      await interactionButtonHandler(interaction);
    } else if (interaction.isAutocomplete()) {
      await interactionAutocompleteHandler(interaction);
    }
  } catch (error) {
    console.error("Error handling interaction:", error);
    if (interaction.isRepliable()) {
      try {
        if (interaction.isButton() && !interaction.ephemeral && (interaction.deferred || interaction.replied)) {
          await interaction.followUp({
            content: "An unexpected error occurred while processing that action.",
            flags: MessageFlags.Ephemeral,
          });
        } else if (interaction.deferred || interaction.replied) {
          await interaction.editReply({
            content: "An unexpected error occurred while processing that action.",
          });
        } else {
          await interaction.reply({
            content: "An unexpected error occurred while processing that action.",
            flags: MessageFlags.Ephemeral,
          });
        }
      } catch (replyError) {
        console.error("Failed to send interaction error reply:", replyError);
      }
    }
  }
}

export default handleInteractions;
