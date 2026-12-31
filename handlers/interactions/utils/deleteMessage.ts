import { Message } from "discord.js";

/**
 * Deletes a message if it exists, ignoring already-deleted messages (10008).
 */
async function deleteMessage(
  message: Message | null | undefined,
): Promise<boolean> {
  if (!message) {
    return false;
  }
  try {
    await message.delete();
    return true;
  } catch (error: any) {
    if (error?.code === 10008) {
      console.info("Message already deleted.");
      return true;
    }
    if (error?.code === 50027) {
      console.error("Failed to delete message: invalid webhook token (50027).");
      return false;
    }
    if (error?.code === 50001 || error?.code === 50013) {
      console.warn(
        `Missing permissions to delete message (${error.code}).`,
      );
      return false;
    }
    console.error("Unknown error deleting message:", error);
    return false;
  }
}

export default deleteMessage;
