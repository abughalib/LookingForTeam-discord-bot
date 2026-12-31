import { EmbedBuilder } from "discord.js";
import { buildFields, capEmbedFields, clampText } from "../utils/embedUtils";
import { AppSettings } from "../utils/settings";

/**
 * Generate Embed Color based on the platform.
 */
function getEmbedColor(platform: string): number {
  switch (platform) {
    case AppSettings.DEFAULT_PLATFORM:
      return AppSettings.EMBED_PC_COLOR;
    case AppSettings.PS_PLATFORM:
      return AppSettings.EMBED_PS_COLOR;
    case AppSettings.XBOX_PLATFORM:
      return AppSettings.EMBED_XBOX_COLOR;
    default:
      return AppSettings.DEFAULT_EMBED_COLOR;
  }
}

/**
 * Creates an embedded message from the given field names and values,
 * enforcing Discord's field count and character length limits.
 */
function embedMessage(
  title: string,
  options: readonly string[],
  values: readonly (string | number | boolean)[],
  nickName: string,
  inline: boolean = false,
  platform: string = "none",
): EmbedBuilder {
  const fields = capEmbedFields(buildFields(options, values, inline));

  return new EmbedBuilder()
    .setColor(getEmbedColor(platform))
    .setTitle(clampText(title, AppSettings.MAX_EMBED_TITLE_LENGTH))
    .setAuthor({ name: `Created by: ${nickName}` })
    .addFields(fields)
    .setTimestamp(Date.now());
}

export default embedMessage;
