import { ButtonInteraction, MessageFlags } from "discord.js";
import { AppSettings } from "../../../utils/settings";
import {
  buildColonizationListResponse,
  getListPaginationState,
} from "../utils/colonizationView";

/**
 * Handles colonization list pagination (Previous / Next buttons) using compact
 * TTL-backed filter tokens so all filters survive pagination within Discord's
 * 100-character customId limit.
 */
async function nextColonizationList(
  interaction: ButtonInteraction,
): Promise<void> {
  try {
    await interaction.deferUpdate();

    const nextPrefix = `${AppSettings.BUTTON_NEXT_COLONIZATION_LIST_ID}:`;
    const prevPrefix = `${AppSettings.BUTTON_PREV_COLONIZATION_LIST_ID}:`;
    const { customId } = interaction;

    if (!customId.startsWith(nextPrefix) && !customId.startsWith(prevPrefix)) {
      await interaction.editReply({
        content:
          "This pagination button is from an older message format. Please run `/colonization_list` again.",
        embeds: [],
        components: [],
      });
      return;
    }

    const payload = customId.startsWith(nextPrefix)
      ? customId.slice(nextPrefix.length)
      : customId.slice(prevPrefix.length);

    const [token, pageStr] = payload.split(":");
    const page = parseInt(pageStr, 10);

    if (!token || !Number.isInteger(page) || page < 1) {
      await interaction.editReply({
        content: "Invalid pagination button. Please run `/colonization_list` again.",
        embeds: [],
        components: [],
      });
      return;
    }

    const state = getListPaginationState(token);
    if (!state) {
      await interaction.editReply({
        content:
          "This list session has expired. Please run `/colonization_list` again.",
        embeds: [],
        components: [],
      });
      return;
    }

    const view = await buildColonizationListResponse({
      page,
      filters: state.filters,
      referenceSystem: state.referenceSystem,
      guild: interaction.guild,
      paginationToken: token,
      includeDismissButton: true,
      refreshRavenColonial: true,
    });

    await interaction.editReply({
      content: view.content ?? null,
      embeds: view.embeds,
      components: view.components,
    });
  } catch (error) {
    console.error("Error handling colonization list pagination:", error);
    const content = "An error occurred while navigating pages.";
    if (interaction.replied || interaction.deferred) {
      await interaction
        .editReply({ content, components: [], embeds: [] })
        .catch(() => {});
    } else {
      await interaction
        .reply({ content, flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
}

export default nextColonizationList;
