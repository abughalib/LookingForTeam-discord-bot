import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
} from "discord.js";
import EdServerTickClient from "../../../utils/edServerTick";
import { AppSettings } from "../../../utils/settings";
import createTickTrendChart from "../../../utils/tickChart";
import deleteInteraction from "../utils/deleteInteractions";

/**
 * Elite Dangerous per-system BGS server tick info & trend chart, powered by https://edservertick.de.
 */
async function eliteServerTickInfo(
  interaction: CommandInteraction,
): Promise<void> {
  await interaction.deferReply().catch((error) => {
    console.error("Error in Elite Server Tick deferReply:", error);
  });

  const options = (interaction as ChatInputCommandInteraction).options;
  const rawSystem = options
    .get(AppSettings.INTERACTION_SYSTEM_NAME_ID)
    ?.value?.toString()
    .trim();

  const closeRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setLabel("Open edservertick.de")
      .setStyle(ButtonStyle.Link)
      .setURL(AppSettings.EDSERVERTICK_SITE_URL),
    new ButtonBuilder()
      .setCustomId(AppSettings.BUTTON_DISMISS_ID)
      .setLabel(AppSettings.BUTTON_CLOSE_LABEL)
      .setStyle(ButtonStyle.Secondary),
  );

  const client = new EdServerTickClient();
  const bundle = await client.getSystemTickBundle(rawSystem);

  if (!bundle) {
    const label = rawSystem || "Sol";
    await interaction
      .editReply({
        content:
          `I couldn't find tick tracking data for **${label}**.\n` +
          "Double-check the system name (try picking one from the suggestions), or the system may not have enough player traffic reports on edservertick.de yet.",
        components: [closeRow],
      })
      .catch((error) => {
        console.error("Error replying when tick system not found:", error);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const { system, prediction, ticks } = bundle;

  if (!prediction && ticks.length === 0) {
    await interaction
      .editReply({
        content:
          `**${system.name}** doesn't have enough detected ticks yet on edservertick.de. ` +
          "Try again after more players visit the system, or leave `system_name` blank to check Sol.",
        components: [closeRow],
      })
      .catch((error) => {
        console.error("Error replying when tick data is empty:", error);
      });
    deleteInteraction(interaction, AppSettings.ERROR_MESSAGE_DISMISS_TIMEOUT);
    return;
  }

  const nowMs = Date.now();
  const embed = new EmbedBuilder()
    .setColor(AppSettings.EMBED_TICK_COLOR)
    .setTitle(`${AppSettings.BOT_ELITE_SERVER_TICK_INFO_TITLE} — ${system.name}`)
    .setURL(`${AppSettings.EDCAS_SYSTEM_BASE_URL}${system.system_address}`)
    .setFooter({
      text: "Data: edservertick.de • Text uses your local time, graph uses UTC",
    });

  // Determine status description in plain English
  let lastTickIso: string | null = prediction?.last_tick ?? null;
  if (!lastTickIso && ticks.length > 0) {
    const latest = [...ticks].sort(
      (a, b) => Date.parse(b.tick_upper) - Date.parse(a.tick_upper),
    )[0];
    lastTickIso = latest?.tick_upper ?? null;
  }

  if (prediction) {
    const nextMs = Date.parse(prediction.next_tick);
    const windowMs = (prediction.window_minutes || 0) * 60 * 1000;
    const windowStartMs = nextMs - windowMs;
    const windowEndMs = nextMs + windowMs;

    if (Number.isFinite(nextMs)) {
      if (nowMs >= windowStartMs && nowMs <= windowEndMs) {
        embed.setDescription(
          `🟡 **Tick window is active right now!**\n` +
            `Window closes <t:${Math.floor(windowEndMs / 1000)}:R> (<t:${Math.floor(windowEndMs / 1000)}:t>).`,
        );
      } else if (nowMs < windowStartMs) {
        embed.setDescription(
          `🟢 Next tick for **${system.name}** is expected <t:${Math.floor(nextMs / 1000)}:R> ` +
            `(±${prediction.window_minutes} min).`,
        );
      } else {
        embed.setDescription(
          `⏳ Waiting for the next tick report for **${system.name}** from player traffic.`,
        );
      }
    }
  } else {
    embed.setDescription(
      `Not enough recent samples yet to predict the next tick for **${system.name}**, ` +
        "so here is the latest detected tick history.",
    );
  }

  if (lastTickIso) {
    const lastMs = Date.parse(lastTickIso);
    if (Number.isFinite(lastMs)) {
      const lastSec = Math.floor(lastMs / 1000);
      embed.addFields({
        name: "Last Detected Tick",
        value: `<t:${lastSec}:F>\n(<t:${lastSec}:R>)`,
        inline: true,
      });
    }
  }

  if (prediction) {
    const nextMs = Date.parse(prediction.next_tick);
    if (Number.isFinite(nextMs)) {
      const nextSec = Math.floor(nextMs / 1000);
      embed.addFields(
        {
          name: "Next Estimated Tick",
          value: `<t:${nextSec}:F>\n(<t:${nextSec}:R>)`,
          inline: true,
        },
        {
          name: "Accuracy Window",
          value: `±${prediction.window_minutes} min\n(${prediction.samples} recent samples)`,
          inline: true,
        },
      );
    }
  }

  const chartUrl = await createTickTrendChart(system.name, ticks);
  if (chartUrl) {
    embed.setImage(chartUrl);
  }

  await interaction
    .editReply({
      embeds: [embed],
      components: [closeRow],
    })
    .catch((error) => {
      console.error("Error in Elite Server Tick Info editReply:", error);
    });

  deleteInteraction(interaction, AppSettings.HELP_MESSAGE_DISMISS_TIMEOUT);
}

export default eliteServerTickInfo;
