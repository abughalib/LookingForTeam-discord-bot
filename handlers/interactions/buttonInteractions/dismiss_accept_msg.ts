import { ButtonInteraction, MessageFlags } from "discord.js";
import deleteMessage from "../utils/deleteMessage";

/**
 * Deletes an accepted-invite message.
 * Only users mentioned in the message can delete it.
 */
async function deleteAcceptMessage(
  interaction: ButtonInteraction,
): Promise<void> {
  const message = interaction.message;
  if (!message) {
    await interaction
      .reply({
        flags: MessageFlags.Ephemeral,
        content: "Message not found.",
      })
      .catch((error) => console.error("deleteAcceptMessage reply failed:", error));
    return;
  }

  if (!message.mentions.users.has(interaction.user.id)) {
    await interaction
      .reply({
        flags: MessageFlags.Ephemeral,
        content: "You are not allowed to delete this message.",
      })
      .catch((error) => console.error("deleteAcceptMessage deny failed:", error));
    return;
  }

  const deleted = await deleteMessage(message);
  await interaction
    .reply({
      flags: MessageFlags.Ephemeral,
      content: deleted
        ? "Message deleted."
        : "Could not delete the message (it may have already been removed or permissions are missing).",
    })
    .catch((error) => console.error("deleteAcceptMessage reply failed:", error));
}

export default deleteAcceptMessage;
