import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
} from "discord.js";
import EDSM from "../../../utils/edsm";
import { AppSettings } from "../../../utils/settings";
import embedMessage from "../../embeded_message";
import CreateButtons from "../utils/createButtons";

/**
 * Number of deaths in a particular system, including PVP interactions.
 * Data is fetched from EDSM. Timeline: Day, Week, Total.
 */
async function systemDeath(
  interaction: CommandInteraction,
  nickName: string,
): Promise<void> {
  const options = (interaction as ChatInputCommandInteraction).options;
  const systemName =
    options.get(AppSettings.INTERACTION_SYSTEM_NAME_ID)?.value?.toString() ||
    AppSettings.DEFAULT_STAR_SYSTEM_NAME;

  const dismissButton = new CreateButtons().createDismissButton(
    AppSettings.BUTTON_DISMISS_ID,
    AppSettings.BUTTON_CLOSE_LABEL,
    ButtonStyle.Secondary,
  );

  await interaction.deferReply().catch((err) => {
    console.error("Error in System Death Info deferReply:", err);
  });

  const edsm = new EDSM();
  const deathInfo = await edsm.getSystemDeath(systemName);

  if (!deathInfo || !deathInfo.deaths) {
    await interaction
      .editReply({
        content: `I couldn't find death reports for **${systemName}** on EDSM. Please double-check the system name spelling.`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in System Death Info (not found):", err);
      });
    return;
  }

  const listFieldHeading = ["System Name", ...AppSettings.SYSTEM_TIMELINE];
  const listFieldValues = [
    deathInfo.name,
    String(deathInfo.deaths.day ?? 0),
    String(deathInfo.deaths.week ?? 0),
    String(deathInfo.deaths.total ?? 0),
  ];

  const embeddedMessage = embedMessage(
    "System Death Info",
    listFieldHeading,
    listFieldValues,
    nickName,
  );

  await interaction
    .editReply({
      embeds: [embeddedMessage],
      components: [dismissButton],
    })
    .catch((err) => {
      console.error("Error in System Death Info editReply:", err);
    });
}

export default systemDeath;
