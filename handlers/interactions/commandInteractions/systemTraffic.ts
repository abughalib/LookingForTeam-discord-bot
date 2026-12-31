import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
  EmbedBuilder,
} from "discord.js";
import {
  cacheSystemTraffic,
  getSystemTrafficFromCache,
} from "../../../utils/database";
import EDSM, { normalizeSystemTraffic } from "../../../utils/edsm";
import { clampText } from "../../../utils/embedUtils";
import { getEliteShipAndCount, parseCachedJson } from "../../../utils/helpers";
import { SystemTrafficInfo } from "../../../utils/models";
import { AppSettings } from "../../../utils/settings";
import CreateButtons from "../utils/createButtons";

function buildShipColumns(
  shipNames: string[],
  shipCounts: string[],
): Array<{ name: string; value: string; inline: boolean }> {
  if (shipNames.length === 0) return [];

  const lines = shipNames.map((name, idx) => `**${shipCounts[idx]}** × ${name}`);
  const colCount = lines.length <= 4 ? 1 : lines.length <= 10 ? 2 : 3;
  const perCol = Math.ceil(lines.length / colCount);
  const fields: Array<{ name: string; value: string; inline: boolean }> = [];

  for (let c = 0; c < colCount; c++) {
    const slice = lines.slice(c * perCol, (c + 1) * perCol);
    if (slice.length === 0) continue;

    let value = slice.join("\n");
    if (value.length > AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH) {
      const kept: string[] = [];
      let len = 0;
      for (const line of slice) {
        if (len + line.length + 1 > AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH - 24) {
          kept.push(`*+${slice.length - kept.length} more*`);
          break;
        }
        kept.push(line);
        len += line.length + 1;
      }
      value = kept.join("\n");
    }

    fields.push({
      name: c === 0 ? `Ships (24h · ${shipNames.length} types)` : "\u200b",
      value,
      inline: true,
    });
  }

  return fields;
}

/**
 * Number of ships passed through the system, breakdown by ship type.
 * Timeline: Day, Week, Total. Renders horizontally in compact 3-column rows.
 */
async function systemTraffic(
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
    console.error("Error in System Traffic Info deferReply:", err);
  });

  const systemTrafficInfo = await getSystemTrafficInfo(systemName);

  if (systemTrafficInfo === null) {
    await interaction
      .editReply({
        content: `I couldn't find traffic info for **${systemName}** on EDSM. Please double-check the system name spelling.`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in System Traffic Info (not found):", err);
      });
    return;
  }

  if (!systemTrafficInfo.traffic) {
    await interaction
      .editReply({
        content: `EDSM doesn't have any ship traffic reports for **${systemName}** yet.`,
        components: [dismissButton],
      })
      .catch((err) => {
        console.error("Error in System Traffic Info (no traffic):", err);
      });
    return;
  }

  const shipsAndCount = getEliteShipAndCount(systemTrafficInfo);
  const shipColumns = buildShipColumns(
    shipsAndCount.shipNames,
    shipsAndCount.shipCount,
  );

  const embed = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setAuthor({ name: `Requested by ${nickName}` })
    .setTitle(
      clampText(
        `${systemTrafficInfo.name} — System Traffic`,
        AppSettings.MAX_EMBED_TITLE_LENGTH,
      ),
    )
    .addFields(
      {
        name: "Today",
        value: Number(systemTrafficInfo.traffic.day ?? 0).toLocaleString("en-US"),
        inline: true,
      },
      {
        name: "This Week",
        value: Number(systemTrafficInfo.traffic.week ?? 0).toLocaleString("en-US"),
        inline: true,
      },
      {
        name: "All Time",
        value: Number(systemTrafficInfo.traffic.total ?? 0).toLocaleString("en-US"),
        inline: true,
      },
      ...shipColumns,
    )
    .setFooter({ text: "Source: EDSM" })
    .setTimestamp(Date.now());

  if (systemTrafficInfo.url) {
    embed.setURL(systemTrafficInfo.url);
  }

  await interaction
    .editReply({
      embeds: [embed],
      components: [dismissButton],
    })
    .catch((error) => {
      console.error("Error in System Traffic Info editReply:", error);
    });
}

async function getSystemTrafficInfo(
  systemName: string,
): Promise<SystemTrafficInfo | null> {
  const cached = await getSystemTrafficFromCache(systemName);
  if (cached) {
    const parsed = parseCachedJson<unknown>(
      cached.data,
      `systemTraffic:${systemName}`,
    );
    const normalized = normalizeSystemTraffic(parsed);
    if (normalized && normalized.traffic) {
      return normalized;
    }
  }

  const edsm = new EDSM();
  const freshData = await edsm.getSystemTrafficInfo(systemName);
  if (!freshData) {
    return null;
  }

  try {
    await cacheSystemTraffic(systemName, freshData);
  } catch (error) {
    console.error("Failed to cache system traffic info:", error);
  }

  return freshData;
}

export default systemTraffic;
