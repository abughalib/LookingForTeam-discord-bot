import { ButtonInteraction, MessageFlags } from "discord.js";
import deleteMessage from "../utils/deleteMessage";

/**
 * Deletes a message when clicked by the user who originally created it.
 * Handles ephemeral messages gracefully via `interaction.update`.
 */
async function dismissButton(interaction: ButtonInteraction): Promise<void> {
  const metadata = interaction.message.interactionMetadata;
  if (!metadata) {
    await interaction
      .reply({
        content: "This message can no longer be closed automatically.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("Dismiss button with null metadata:", error);
      });
    return;
  }

  if (metadata.user.id !== interaction.user.id) {
    await interaction
      .reply({
        content: "Only the person who created this post can delete or close it.",
        flags: MessageFlags.Ephemeral,
      })
      .catch((error) => {
        console.error("Non-author attempted dismiss:", error);
      });
    return;
  }

  if (interaction.message.flags.has(MessageFlags.Ephemeral)) {
    await interaction
      .update({
        content: "Dismissed.",
        embeds: [],
        components: [],
      })
      .catch((error) => {
        console.error("Failed to dismiss ephemeral message:", error);
      });
    return;
  }

  await deleteMessage(interaction.message);
  await interaction
    .reply({
      content: "Your message is deleted.",
      flags: MessageFlags.Ephemeral,
    })
    .catch((error) => {
      console.error("Failed to reply after deleting message:", error);
    });
}

export default dismissButton;
