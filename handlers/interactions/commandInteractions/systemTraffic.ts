import {
  ButtonStyle,
  ChatInputCommandInteraction,
  CommandInteraction,
} from "discord.js";
import {
  cacheSystemTraffic,
  getSystemTrafficFromCache,
} from "../../../utils/database";
import EDSM, { normalizeSystemTraffic } from "../../../utils/edsm";
import { getEliteShipAndCount, parseCachedJson } from "../../../utils/helpers";
import { SystemTrafficInfo } from "../../../utils/models";
import { AppSettings } from "../../../utils/settings";
import embedMessage from "../../embeded_message";
import CreateButtons from "../utils/createButtons";

const FIXED_TRAFFIC_FIELDS = 1 + AppSettings.SYSTEM_TIMELINE.length; // System Name + Today/Week/All Time
const MAX_SHIP_FIELDS_WITH_SUMMARY =
  AppSettings.MAX_EMBED_FIELDS - FIXED_TRAFFIC_FIELDS - 1; // Reserve 1 slot for "Other Ships"

/**
 * Number of ships passed through the system, breakdown by ship type.
 * Timeline: Day, Week, Total.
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
  const maxDirectShips =
    shipsAndCount.shipNames.length >
    AppSettings.MAX_EMBED_FIELDS - FIXED_TRAFFIC_FIELDS
      ? MAX_SHIP_FIELDS_WITH_SUMMARY
      : shipsAndCount.shipNames.length;

  const listFieldHeading: string[] = [
    "System Name",
    ...AppSettings.SYSTEM_TIMELINE,
    ...shipsAndCount.shipNames.slice(0, maxDirectShips),
  ];

  const listFieldValue: string[] = [
    systemTrafficInfo.name,
    String(systemTrafficInfo.traffic.day ?? 0),
    String(systemTrafficInfo.traffic.week ?? 0),
    String(systemTrafficInfo.traffic.total ?? 0),
    ...shipsAndCount.shipCount.slice(0, maxDirectShips),
  ];

  if (shipsAndCount.shipNames.length > maxDirectShips) {
    const omittedCount = shipsAndCount.shipNames.length - maxDirectShips;
    const omittedTotal = shipsAndCount.shipCount
      .slice(maxDirectShips)
      .reduce((sum, countStr) => sum + Number(countStr || 0), 0);
    listFieldHeading.push(`Other Ships (${omittedCount} types)`);
    listFieldValue.push(omittedTotal.toString());
  }

  const embeddedMessage = embedMessage(
    "System Traffic Info",
    listFieldHeading,
    listFieldValue,
    nickName,
  );

  await interaction
    .editReply({
      embeds: [embeddedMessage],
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
