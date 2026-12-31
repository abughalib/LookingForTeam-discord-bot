import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
  MessageFlags,
} from "discord.js";
import crypto from "crypto";
import path from "path";
import {
  askEliteDangerousAIDetailed,
  AskAiResponse,
} from "../../../utils/ai";
import {
  aiUserCooldown,
  QueueFullError,
  TtlCache,
} from "../../../utils/ai/concurrency";
import { formatSourcesForEmbed } from "../../../utils/ai/queryProcessor";
import { clampText } from "../../../utils/embedUtils";
import { AppSettings } from "../../../utils/settings";

export interface StoredAiReply {
  question: string;
  answer: string;
  embedData: ReturnType<EmbedBuilder["toJSON"]>;
  imagePaths?: string[];
  userId: string;
}

export function buildImageAttachments(imagePaths?: string[]): AttachmentBuilder[] {
  if (!imagePaths || imagePaths.length === 0) return [];
  return imagePaths.slice(0, 2).map((filePath) =>
    new AttachmentBuilder(filePath, { name: path.basename(filePath) }),
  );
}

// Short token store so button customIds stay well under Discord's 100-char limit
export const aiReplyStore = new TtlCache<StoredAiReply>(30 * 60 * 1000, 200);

const ORIGIN_LABELS: Record<AskAiResponse["origin"], string> = {
  kb: "Local Guides",
  live: "Live Data",
  web: "Web Search",
  mixed: "Guides + Web",
  refusal: "Out of Scope",
  error: "Notice",
};

const PROVIDER_LABELS: Record<AskAiResponse["provider"], string> = {
  gemini: "Gemini",
  ollama: "Local AI",
  none: "",
};

export function buildAskAiEmbed(res: AskAiResponse): EmbedBuilder {
  const header = `**Q: ${clampText(res.question, 400)}**\n\n`;
  const remainingBudget = Math.max(
    100,
    AppSettings.MAX_EMBED_DESCRIPTION_LENGTH - header.length,
  );
  const description = `${header}${clampText(res.answer, remainingBudget)}`;

  const embed = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setTitle("Looking For Team AI")
    .setDescription(description);

  const sourcesText = formatSourcesForEmbed(res.sources);
  if (sourcesText) {
    embed.addFields({
      name: "Sources",
      value: sourcesText,
      inline: false,
    });
  }

  const footerParts = [ORIGIN_LABELS[res.origin]];
  const providerLabel = PROVIDER_LABELS[res.provider];
  if (providerLabel) footerParts.push(providerLabel);
  if (res.subQueries && res.subQueries.length > 1) {
    footerParts.push(`${res.subQueries.length}-step search`);
  }
  if (res.cached) footerParts.push("Cached");
  footerParts.push(`${(res.latencyMs / 1000).toFixed(1)}s`);
  footerParts.push("Double-check important facts");
  embed.setFooter({ text: footerParts.join(" • ") });

  return embed;
}

export function buildAskAiButtons(
  token: string,
  origin: AskAiResponse["origin"],
): ActionRowBuilder<ButtonBuilder> {
  const row = new ActionRowBuilder<ButtonBuilder>();

  if (origin !== "error" && origin !== "refusal") {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${AppSettings.BUTTON_AI_SHARE_PREFIX}:${token}`)
        .setLabel(AppSettings.BUTTON_AI_SHARE_LABEL)
        .setStyle(ButtonStyle.Primary),
    );
  }

  if (origin !== "web" && origin !== "refusal") {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${AppSettings.BUTTON_AI_SEARCH_WEB_PREFIX}:${token}`)
        .setLabel(AppSettings.BUTTON_AI_SEARCH_WEB_LABEL)
        .setStyle(ButtonStyle.Secondary),
    );
  }

  row.addComponents(
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_DISMISS_ID)
      .setLabel(AppSettings.BUTTON_CLOSE_LABEL)
      .setStyle(ButtonStyle.Secondary),
  );

  return row;
}

export default async function askAi(
  interaction: CommandInteraction,
): Promise<void> {
  // Defer reply because RAG + CPU LLM takes a few seconds.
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

  const waitMs = aiUserCooldown.consume(interaction.user.id);
  if (waitMs > 0) {
    const secs = Math.max(1, Math.ceil(waitMs / 1000));
    await interaction.editReply(
      `Please wait **${secs}s** before asking another question so the server stays responsive.`,
    );
    return;
  }

  let lastStatusEdit = 0;
  const onStatus = async (status: string) => {
    const now = Date.now();
    if (now - lastStatusEdit < 900) return;
    lastStatusEdit = now;
    await interaction.editReply({ content: `⏳ ${status}` }).catch(() => {});
  };

  let response: AskAiResponse;
  try {
    response = await askEliteDangerousAIDetailed(question, { onStatus });
  } catch (error: any) {
    const msg =
      error instanceof QueueFullError
        ? error.message
        : "Sorry, I ran into an error while processing your question.";
    await interaction.editReply({ content: msg }).catch(() => {});
    return;
  }

  const embed = buildAskAiEmbed(response);
  const files = buildImageAttachments(response.imagePaths);
  const token = crypto.randomBytes(6).toString("hex");
  aiReplyStore.set(token, {
    question: response.question,
    answer: response.answer,
    embedData: embed.toJSON(),
    imagePaths: response.imagePaths,
    userId: interaction.user.id,
  });

  const row = buildAskAiButtons(token, response.origin);

  await interaction
    .editReply({ content: "", embeds: [embed], files, components: [row] })
    .catch((error) => {
      console.error("[askAi] Failed to edit reply:", error);
    });
}
