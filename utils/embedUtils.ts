import { APIEmbedField, Embed, EmbedBuilder } from "discord.js";
import { AppSettings } from "./settings";

/**
 * Truncates text to fit Discord embed length limits and replaces empty values.
 */
export function clampText(
  value: string | number | boolean | null | undefined,
  maxLength: number,
  emptyFallback: string = "N/A",
): string {
  const str =
    value === null || value === undefined ? "" : String(value).trim();
  if (!str) return emptyFallback;
  if (str.length <= maxLength) return str;
  if (maxLength <= 3) return str.slice(0, maxLength);
  return str.slice(0, maxLength - 3) + "...";
}

/**
 * Builds sanitized Discord embed fields from parallel name and value arrays.
 */
export function buildFields(
  names: readonly string[],
  values: readonly (string | number | boolean | null | undefined)[],
  inline: boolean = false,
): APIEmbedField[] {
  const length = Math.min(names.length, values.length);
  const fields: APIEmbedField[] = [];

  for (let i = 0; i < length; i++) {
    fields.push({
      name: clampText(names[i], AppSettings.MAX_EMBED_FIELD_NAME_LENGTH),
      value: clampText(values[i], AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
      inline,
    });
  }

  return fields;
}

/**
 * Enforces Discord's hard limit of 25 fields per embed.
 * Optionally appends a summary field counting omitted entries.
 */
export function capEmbedFields(
  fields: APIEmbedField[],
  overflowSummary?: (omittedCount: number) => APIEmbedField,
  maxFields: number = AppSettings.MAX_EMBED_FIELDS,
): APIEmbedField[] {
  if (fields.length <= maxFields) {
    return fields;
  }

  if (!overflowSummary) {
    return fields.slice(0, maxFields);
  }

  const keepCount = Math.max(0, maxFields - 1);
  const omittedCount = fields.length - keepCount;
  return [...fields.slice(0, keepCount), overflowSummary(omittedCount)];
}

/**
 * Rebuilds a wing embed with updated fields while preserving color, author,
 * URL, footer, and valid timestamp.
 */
export function cloneWingEmbed(
  original: Embed,
  newFields: APIEmbedField[],
): EmbedBuilder {
  const rebuilt = new EmbedBuilder()
    .setColor(original.data.color ?? AppSettings.DEFAULT_EMBED_COLOR)
    .setTitle(
      clampText(
        original.data.title ?? "Team Request",
        AppSettings.MAX_EMBED_TITLE_LENGTH,
      ),
    )
    .addFields(capEmbedFields(newFields));

  if (original.data.author?.name) {
    rebuilt.setAuthor({ name: original.data.author.name });
  }
  if (original.data.url) {
    rebuilt.setURL(original.data.url);
  }
  if (original.data.footer?.text) {
    rebuilt.setFooter({ text: original.data.footer.text });
  }
  if (original.timestamp) {
    const tsMs = Date.parse(original.timestamp);
    if (Number.isFinite(tsMs)) {
      rebuilt.setTimestamp(tsMs);
    }
  }

  return rebuilt;
}
