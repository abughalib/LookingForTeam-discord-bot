import {
  ButtonInteraction,
  EmbedBuilder,
  MessageFlags,
  TextChannel,
} from "discord.js";
import crypto from "crypto";
import { askEliteDangerousAIDetailed } from "../../../utils/ai";
import { QueueFullError } from "../../../utils/ai/concurrency";
import { AppSettings } from "../../../utils/settings";
import {
  aiReplyStore,
  buildAskAiButtons,
  buildAskAiEmbed,
  buildImageAttachments,
} from "../commandInteractions/askAi";
import CreateButtons from "../utils/createButtons";
import deleteMessage from "../utils/deleteMessage";

/**
 * Handles `Share in Channel`, `Search Web`, and `Delete` (shared) buttons on `/ask` replies.
 */
export async function handleAskAiButton(
  interaction: ButtonInteraction,
): Promise<void> {
  const { customId } = interaction;
  const deleteSharedPrefix = `${AppSettings.BUTTON_AI_DELETE_SHARED_PREFIX}:`;
  if (customId.startsWith(deleteSharedPrefix)) {
    const ownerId = customId.slice(deleteSharedPrefix.length);
    if (!ownerId || ownerId !== interaction.user.id) {
      await interaction
        .reply({
          content: "Only the person who shared this message can delete it.",
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
      return;
    }

    const deleted = await deleteMessage(interaction.message);
    await interaction
      .reply({
        content: deleted
          ? "Message deleted."
          : "Could not delete the message (it may have already been removed or permissions are missing).",
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => {});
    return;
  }

  const isShare = customId.startsWith(`${AppSettings.BUTTON_AI_SHARE_PREFIX}:`);
  const isWeb = customId.startsWith(`${AppSettings.BUTTON_AI_SEARCH_WEB_PREFIX}:`);
  if (!isShare && !isWeb) return;

  const token = customId.slice(customId.indexOf(":") + 1);
  const stored = aiReplyStore.get(token);

  if (!stored) {
    await interaction
      .reply({
        content: "That AI response expired — please run `/ask` again.",
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => {});
    return;
  }

  if (isShare) {
    const channel = interaction.channel;
    if (!channel || !("send" in channel)) {
      await interaction
        .reply({
          content: "I can't share messages in this channel.",
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
      return;
    }

    try {
      const embed = EmbedBuilder.from(stored.embedData);
      const files = buildImageAttachments(stored.imagePaths);
      const deleteRow = new CreateButtons().createDismissButton(
        `${AppSettings.BUTTON_AI_DELETE_SHARED_PREFIX}:${interaction.user.id}`,
      );
      await (channel as TextChannel).send({
        content: `Shared by <@${interaction.user.id}>:`,
        embeds: [embed],
        files,
        components: [deleteRow],
      });
      await interaction
        .reply({
          content: "Shared in this channel!",
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    } catch (error) {
      console.error("[askAiButtons] Failed to share embed:", error);
      await interaction
        .reply({
          content: "Couldn't post in this channel (check my Send Messages permission).",
          flags: MessageFlags.Ephemeral,
        })
        .catch(() => {});
    }
    return;
  }

  // `Search Web` re-runs the question forcing LangSearch fallback
  await interaction
    .deferUpdate()
    .catch(() => {});

  await interaction
    .editReply({
      content: "⏳ Searching the web for Elite Dangerous info…",
      embeds: [],
      components: [],
    })
    .catch(() => {});

  try {
    const webRes = await askEliteDangerousAIDetailed(stored.question, {
      forceWeb: true,
    });
    const embed = buildAskAiEmbed(webRes);
    const nextToken = crypto.randomBytes(6).toString("hex");
    aiReplyStore.set(nextToken, {
      question: webRes.question,
      answer: webRes.answer,
      embedData: embed.toJSON(),
      userId: interaction.user.id,
    });
    const row = buildAskAiButtons(nextToken, webRes.origin);

    await interaction
      .editReply({ content: "", embeds: [embed], components: [row] })
      .catch(() => {});
  } catch (error: any) {
    const msg =
      error instanceof QueueFullError
        ? error.message
        : "Web search failed right now. Please try again in a moment.";
    await interaction
      .editReply({ content: msg, embeds: [], components: [] })
      .catch(() => {});
  }
}
