import {
  ButtonInteraction,
  CacheType,
  CommandInteraction,
  Message,
  MessageFlags,
} from "discord.js";
import deleteMessage from "./deleteMessage";

const MAX_TIMEOUT_MS = 2_147_483_647; // Max 32-bit signed int for setTimeout

/**
 * Schedules deletion of an interaction reply after `timeout` milliseconds.
 * Captures the Message handle upfront so public messages can still be deleted
 * after Discord's 15-minute interaction webhook token expires (error 50027).
 * Intentionally returns void so callers do not mistakenly await the timer delay.
 */
function deleteInteraction(
  interaction: ButtonInteraction<CacheType> | CommandInteraction<CacheType>,
  timeout: number,
): void {
  const safeTimeout = Math.min(Math.max(0, timeout), MAX_TIMEOUT_MS);

  // Capture the message handle before the webhook token expires (15m limit)
  const messagePromise: Promise<Message | null> = interaction
    .fetchReply()
    .catch(() => null);

  const timer = setTimeout(async () => {
    try {
      await interaction.deleteReply();
    } catch (error: any) {
      if (error?.code === 10008) {
        console.info("Message already deleted.");
      } else if (error?.code === 50027) {
        const message = await messagePromise;
        if (message && !message.flags.has(MessageFlags.Ephemeral)) {
          await deleteMessage(message);
        }
      } else {
        console.error("Failed to delete interaction reply:", error);
      }
    }
  }, safeTimeout);

  // Allow Node to exit cleanly during shutdown even if timers are pending
  timer.unref?.();
}

export default deleteInteraction;
