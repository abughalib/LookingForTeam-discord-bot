import {
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
  MessageFlags,
} from "discord.js";
import { askEliteDangerousAI } from "../../../utils/ai";
import { clampText } from "../../../utils/embedUtils";
import { AppSettings } from "../../../utils/settings";

export default async function askAi(
  interaction: CommandInteraction,
): Promise<void> {
  // Defer reply because the AI pipeline takes a few seconds.
  // Silently discard stale interactions (Discord error 10062).
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (error: any) {
    if (error?.code === 10062) {
      console.warn("[askAi] Discarded stale interaction (10062).");
      return;
    }
    throw error;
  }

  const question = (interaction as ChatInputCommandInteraction).options
    .get(AppSettings.INTERACTION_ASK_AI_QUESTION_ID)
    ?.value?.toString()
    .trim();

  if (!question) {
    await interaction.editReply("Please provide a valid question for the AI.");
    return;
  }

  const answer = await askEliteDangerousAI(question);

  const header = `**Q: ${clampText(question, 500)}**\n\n`;
  const remainingBudget = Math.max(
    100,
    AppSettings.MAX_EMBED_DESCRIPTION_LENGTH - header.length,
  );
  const description = `${header}${clampText(answer, remainingBudget)}`;

  const embed = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setTitle("Looking For Team AI")
    .setDescription(description)
    .setFooter({
      text: "Please double check the facts; the AI is not always right.",
    });

  await interaction.editReply({ embeds: [embed] }).catch((error) => {
    console.error("[askAi] Failed to edit reply:", error);
  });
}
