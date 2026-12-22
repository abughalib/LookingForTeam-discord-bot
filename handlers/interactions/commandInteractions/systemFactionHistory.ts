import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  MessageFlags,
} from "discord.js";
import EDSM from "../../../utils/edsm";
import createInfluenceChart from "../../../utils/influenceChart";
import { AppSettings } from "../../../utils/settings";
import { SystemFactionInfo } from "../../../utils/systemInfoModel";
import systemEmbedMessage from "../../systemInfoEmbed";
import CreateButtons from "../utils/createButtons";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Faction influence over a period of time in a particular system.
 */
async function systemfactionHistory(
  interaction: CommandInteraction,
): Promise<void> {
  const options = (interaction as ChatInputCommandInteraction).options;
  const systemName =
    options.get(AppSettings.INTERACTION_SYSTEM_NAME_ID)?.value?.toString() ||
    AppSettings.DEFAULT_STAR_SYSTEM_NAME;

  const rawDays = options.get(AppSettings.INTERACTION_DAY_NAME_ID)?.value;
  const days =
    rawDays !== undefined && rawDays !== null ? Number(rawDays) : 10;

  if (!Number.isInteger(days) || days < 1 || days > 100) {
    await interaction
      .reply({
        flags: MessageFlags.Ephemeral,
        content: "Days must be a whole number between 1 and 100.",
      })
      .catch((err) => {
        console.error("Error in faction history validation reply:", err);
      });
    return;
  }

  await interaction.deferReply().catch((err) => {
    console.error("Error in System faction history deferReply:", err);
  });

  const dismissButton = new CreateButtons().createDismissButton(
    AppSettings.BUTTON_DISMISS_ID,
    AppSettings.BUTTON_CLOSE_LABEL,
    ButtonStyle.Secondary,
  );
  const edsm = new EDSM();

  const systemFactionInfo: SystemFactionInfo | null =
    await edsm.getSystemFactionInfo(systemName, 1);

  if (!systemFactionInfo || !systemFactionInfo.factions) {
    await interaction
      .editReply({
        content: `I couldn't find **${systemName}** on EDSM. Please double-check the system name spelling.`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in faction history editReply:", err);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const factions = systemFactionInfo.factions;
  if (factions.length === 0) {
    await interaction
      .editReply({
        content: `Uninhabited System: ${systemName}`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in faction history editReply:", err);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const chartUrl = await createInfluenceChart(factions, days);
  const inaraSystemUrl = `${AppSettings.BOT_INARA_SYSTEM_SEARCH_URL}${encodeURIComponent(systemName)}`;

  const embeddedMessage = systemEmbedMessage(systemFactionInfo);
  embeddedMessage.setTitle(`Faction History for ${systemFactionInfo.name}`);
  embeddedMessage.setURL(inaraSystemUrl);

  if (chartUrl) {
    embeddedMessage.setImage(chartUrl);
  } else {
    embeddedMessage.setDescription(
      "Influence history graph is currently unavailable for this system.",
    );
  }

  await interaction
    .editReply({
      embeds: [embeddedMessage],
      components: [dismissButton],
    })
    .catch((err) => {
      console.error("Error in faction history editReply:", err);
    });
}

export default systemfactionHistory;
