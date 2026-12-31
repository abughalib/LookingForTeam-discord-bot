import { EmbedBuilder } from "discord.js";
import { buildFields, capEmbedFields, clampText } from "../utils/embedUtils";
import { AppSettings } from "../utils/settings";
import { SystemFactionInfo } from "../utils/systemInfoModel";

/**
 * Creates an embedded message from the system faction info.
 */
function systemEmbedMessage(systemInfo: SystemFactionInfo): EmbedBuilder {
  let lastUpdated = 0;
  const options: string[] = [];
  const values: string[] = [];

  for (const faction of systemInfo.factions) {
    if (faction.influence * 100 < 1) {
      continue;
    }
    options.push(
      `${faction.name} (${faction.allegiance}-${faction.government})`,
    );
    values.push(`${(faction.influence * 100).toFixed(2)}% (${faction.state})`);
    lastUpdated = Math.max(lastUpdated, faction.lastUpdate || 0);
  }

  const embed = new EmbedBuilder()
    .setColor(AppSettings.DEFAULT_EMBED_COLOR)
    .setTitle(clampText(systemInfo.name, AppSettings.MAX_EMBED_TITLE_LENGTH))
    .setAuthor({ name: "System Info" })
    .setFooter({ text: "Last Updated" });

  if (options.length > 0) {
    const fields = capEmbedFields(
      buildFields(options, values),
      (omitted) => ({
        name: "Other Factions",
        value: `${omitted} additional faction(s) omitted`,
      }),
    );
    embed.addFields(fields);
  } else {
    embed.setDescription("No factions above 1% influence were found.");
  }

  if (lastUpdated > 0) {
    embed.setTimestamp(lastUpdated * 1000);
  }

  return embed;
}

export default systemEmbedMessage;
