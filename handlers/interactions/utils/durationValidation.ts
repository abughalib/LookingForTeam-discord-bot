import { CommandInteraction, MessageFlags } from "discord.js";
import {
  checkDurationValidation,
  DurationValidation,
} from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";

async function respondWithError(
  interaction: CommandInteraction,
  content: string,
): Promise<void> {
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content });
    } else {
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    }
  } catch (err) {
    console.error("Error sending duration validation message:", err);
  }
}

/**
 * Validates a duration/time value strictly in hours (0 <= hours <= MAXIMUM_HOURS_TEAM).
 * Unit conversion (values > 10 treated as minutes) must happen BEFORE calling this function.
 */
async function isValidDuration(
  interaction: CommandInteraction,
  hours: number,
  customLimitMessage?: string,
): Promise<boolean> {
  switch (checkDurationValidation(hours)) {
    case DurationValidation.INVALID:
      await respondWithError(interaction, "Please enter a valid non-negative duration.");
      return false;
    case DurationValidation.LIMIT_EXCEEDED:
      await respondWithError(
        interaction,
        customLimitMessage ??
          `You cannot request for more than ${AppSettings.MAXIMUM_HOURS_TEAM} hours.`,
      );
      return false;
    case DurationValidation.VALID:
      return true;
  }
}

export default isValidDuration;
