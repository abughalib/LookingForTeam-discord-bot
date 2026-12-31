import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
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
 * Shows live factions, influence %, states, and the influence history graph
 * for a star system (`/systemfaction <system_name> [days]`).
 * Merges the former `/factionhistory` command into one cached call.
 */
async function systemFactionInfo(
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
        console.error("Error in systemfaction validation reply:", err);
      });
    return;
  }

  await interaction.deferReply().catch((err) => {
    console.error("Error in System Faction deferReply:", err);
  });

  const dismissButton = new CreateButtons().createDismissButton(
    AppSettings.BUTTON_DISMISS_ID,
    AppSettings.BUTTON_CLOSE_LABEL,
    ButtonStyle.Secondary,
  );
  const edsm = new EDSM();

  // Always fetch with showHistory=1 (cached 3h in memory; also satisfies wing enrichment lookups)
  const factionInfo: SystemFactionInfo | null =
    await edsm.getSystemFactionInfo(systemName, 1);

  if (!factionInfo || !factionInfo.id) {
    await interaction
      .editReply({
        content: `I couldn't find **${systemName}** on EDSM. Please double-check the system name spelling.`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in System Faction editReply:", err);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  if (
    !factionInfo.controllingFaction ||
    !factionInfo.factions ||
    factionInfo.factions.length === 0
  ) {
    const uninhabitedEmbed = new EmbedBuilder()
      .setTitle(`Uninhabited System: ${factionInfo.name}`)
      .setColor(AppSettings.DEFAULT_EMBED_COLOR);
    if (factionInfo.url) {
      uninhabitedEmbed.setURL(factionInfo.url);
    }

    await interaction
      .editReply({
        embeds: [uninhabitedEmbed],
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in System Faction editReply:", err);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const inaraSystemUrl = `${AppSettings.BOT_INARA_SYSTEM_SEARCH_URL}${encodeURIComponent(factionInfo.name)}`;
  const embeddedMessage = systemEmbedMessage(factionInfo);
  embeddedMessage.setURL(inaraSystemUrl);

  if (days > 1) {
    const chartUrl = await createInfluenceChart(factionInfo.factions, days);
    if (chartUrl) {
      embeddedMessage.setImage(chartUrl);
      embeddedMessage.setDescription(
        `Controlling faction: **${factionInfo.controllingFaction.name}** · ${days}-day influence chart`,
      );
    } else {
      embeddedMessage.setDescription(
        `Controlling faction: **${factionInfo.controllingFaction.name}** · *Influence history graph unavailable*`,
      );
    }
  } else {
    embeddedMessage.setDescription(
      `Controlling faction: **${factionInfo.controllingFaction.name}**`,
    );
  }

  await interaction
    .editReply({
      embeds: [embeddedMessage],
      components: [dismissButton],
    })
    .catch((err) => {
      console.error("Error in System Faction editReply:", err);
    });
}

export default systemFactionInfo;
