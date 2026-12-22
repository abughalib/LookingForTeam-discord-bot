import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
} from "discord.js";
import EDSM from "../../../utils/edsm";
import { AppSettings } from "../../../utils/settings";
import { SystemFactionInfo } from "../../../utils/systemInfoModel";
import systemEmbedMessage from "../../systemInfoEmbed";
import CreateButtons from "../utils/createButtons";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Shows influence of all factions in the system.
 */
async function systemFactionInfo(
  interaction: CommandInteraction,
): Promise<void> {
  const options = (interaction as ChatInputCommandInteraction).options;
  const systemName =
    options.get(AppSettings.INTERACTION_SYSTEM_NAME_ID)?.value?.toString() ||
    AppSettings.DEFAULT_STAR_SYSTEM_NAME;

  await interaction.deferReply().catch((err) => {
    console.error("Error in System Faction deferReply:", err);
  });

  const dismissButton = new CreateButtons().createDismissButton(
    AppSettings.BUTTON_DISMISS_ID,
    AppSettings.BUTTON_CLOSE_LABEL,
    ButtonStyle.Secondary,
  );
  const edsm = new EDSM();

  const factionInfo: SystemFactionInfo | null =
    await edsm.getSystemFactionInfo(systemName);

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

  const inaraSystemUrl = `${AppSettings.BOT_INARA_SYSTEM_SEARCH_URL}${encodeURIComponent(systemName)}`;
  const embeddedMessage = systemEmbedMessage(factionInfo);
  embeddedMessage.setURL(inaraSystemUrl);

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
