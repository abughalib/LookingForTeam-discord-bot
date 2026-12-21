import { CommandInteraction, EmbedBuilder } from "discord.js";
import BGSInfo from "../../../utils/eliteBgs";
import { TickInfo } from "../../../utils/models";
import { AppSettings } from "../../../utils/settings";
import CreateButtons from "../utils/createButtons";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Elite Dangerous Server Tick Info.
 * Checkout: https://forums.frontier.co.uk/threads/when-and-what-is-the-tick.400292/
 */
async function eliteServerTickInfo(
  interaction: CommandInteraction,
): Promise<void> {
  await interaction.deferReply().catch((error) => {
    console.error("Error in Elite Server Tick deferReply:", error);
  });

  const eliteBGS = new BGSInfo();
  const tickInfo: TickInfo | null = await eliteBGS.getLastTick();

  if (!tickInfo) {
    await interaction
      .editReply({
        content: "Cannot find Tick Info!",
      })
      .catch((error) => {
        console.error("Cannot find Tick Info:", error);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const tickMs = Date.parse(tickInfo.time);
  const updatedMs = Date.parse(tickInfo.updated_at);

  const tickDisplay = Number.isFinite(tickMs)
    ? `<t:${Math.floor(tickMs / 1000)}:F>`
    : tickInfo.time || "Unknown";

  const embeddedMessage = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setTitle(AppSettings.BOT_ELITE_SERVER_TICK_INFO_TITLE)
    .addFields([
      {
        name: "Tick Time",
        value: tickDisplay,
      },
    ])
    .setFooter({ text: "Last Updated" });

  if (Number.isFinite(updatedMs)) {
    embeddedMessage.setTimestamp(updatedMs);
  }

  const dismissButton = new CreateButtons().createDismissButton();

  await interaction
    .editReply({
      embeds: [embeddedMessage],
      components: [dismissButton],
    })
    .catch((error) => {
      console.error("Error in Elite Server Tick Info editReply:", error);
    });

  deleteInteraction(interaction, AppSettings.HELP_MESSAGE_DISMISS_TIMEOUT);
}

export default eliteServerTickInfo;
