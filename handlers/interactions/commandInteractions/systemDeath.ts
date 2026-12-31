import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
} from "discord.js";
import EDSM from "../../../utils/edsm";
import { clampText } from "../../../utils/embedUtils";
import { AppSettings } from "../../../utils/settings";
import CreateButtons from "../utils/createButtons";

/**
 * Number of deaths in a particular system, including PVP interactions.
 * Data is fetched from EDSM (cached 2h). Renders horizontally in 3 columns.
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

  const embed = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setAuthor({ name: `Requested by ${nickName}` })
    .setTitle(
      clampText(
        `${deathInfo.name} — System Deaths`,
        AppSettings.MAX_EMBED_TITLE_LENGTH,
      ),
    )
    .addFields(
      {
        name: "Today",
        value: Number(deathInfo.deaths.day ?? 0).toLocaleString("en-US"),
        inline: true,
      },
      {
        name: "This Week",
        value: Number(deathInfo.deaths.week ?? 0).toLocaleString("en-US"),
        inline: true,
      },
      {
        name: "All Time",
        value: Number(deathInfo.deaths.total ?? 0).toLocaleString("en-US"),
        inline: true,
      },
    )
    .setFooter({ text: "Source: EDSM" })
    .setTimestamp(Date.now());

  if (deathInfo.url) {
    embed.setURL(deathInfo.url);
  }

  await interaction
    .editReply({
      embeds: [embed],
      components: [dismissButton],
    })
    .catch((err) => {
      console.error("Error in System Death Info editReply:", err);
    });
}

export default systemDeath;
