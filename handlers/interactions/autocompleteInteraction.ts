import { AutocompleteInteraction } from "discord.js";
import {
  searchActivities,
  searchSubActivities,
} from "../../utils/activities";
import { queryColonizationProjects } from "../../utils/database";
import EdServerTickClient, {
  DEFAULT_TICK_SYSTEM,
} from "../../utils/edServerTick";
import { clampText } from "../../utils/embedUtils";
import {
  formatHoursCompact,
  normalizeProjectName,
  parseFriendlyDurationToHours,
  parseFriendlyWhenToHours,
} from "../../utils/helpers";
import { AppSettings, InteractionChoices } from "../../utils/settings";

const COLONIZATION_AUTOCOMPLETE_COMMANDS = new Set<string>([
  AppSettings.BOT_COLONIZATION_REMOVE_COMMAND_NAME,
  AppSettings.BOT_COLONIZATION_LEAVE_COMMAND_NAME,
  AppSettings.BOT_COLONIZATION_PROGRESS_COMMAND_NAME,
  AppSettings.INTERACTION_COLONIZATION_PARTICIPATE_COMMAND_NAME,
  AppSettings.INTERACTION_COLONIZATION_UPDATE_COMMAND_NAME,
]);

function filterPresets(
  presets: readonly InteractionChoices<string>[],
  query: string,
): Array<{ name: string; value: string }> {
  const lowered = query.trim().toLowerCase();
  if (!lowered) {
    return presets.map((p) => ({ name: p.name, value: p.value }));
  }
  return presets
    .filter(
      (p) =>
        p.name.toLowerCase().includes(lowered) ||
        p.value.toLowerCase().includes(lowered),
    )
    .map((p) => ({ name: p.name, value: p.value }));
}

async function respondWithColonizationProjects(
  interaction: AutocompleteInteraction,
  query: string,
): Promise<void> {
  const normalized = normalizeProjectName(query);
  const { items } = await queryColonizationProjects(1, 25, {
    projectName: normalized || undefined,
  });
  await interaction.respond(
    items.map((project) => ({
      name: clampText(
        `${project.projectName} (${project.systemName})`,
        100,
      ),
      value: project.projectName,
    })),
  );
}

/**
 * Handles Discord autocomplete interactions for `/wing`, `/lastservertick`,
 * and `/colonization_*` project commands.
 * Must respond within 3 seconds with at most 25 suggestions.
 */
async function interactionAutocompleteHandler(
  interaction: AutocompleteInteraction,
): Promise<void> {
  const focused = interaction.options.getFocused(true);
  const query = String(focused.value ?? "");

  try {
    // /lastservertick -> system_name autocomplete backed by edservertick.de
    if (
      interaction.commandName === AppSettings.BOT_ELITE_SERVER_TICK_INFO &&
      focused.name === AppSettings.INTERACTION_SYSTEM_NAME_ID
    ) {
      const trimmed = query.trim();
      if (trimmed.length < 2) {
        await interaction.respond([
          {
            name: `${DEFAULT_TICK_SYSTEM.name} (default)`,
            value: `${DEFAULT_TICK_SYSTEM.system_address}:${DEFAULT_TICK_SYSTEM.name}`,
          },
        ]);
        return;
      }

      const systems = await new EdServerTickClient().searchSystems(
        trimmed,
        10,
        AppSettings.ENRICHMENT_HTTP_TIMEOUT_MS,
      );
      await interaction.respond(
        systems.map((sys) => ({
          name: clampText(sys.name, 100),
          value: clampText(`${sys.system_address}:${sys.name}`, 100),
        })),
      );
      return;
    }

    // /colonization_join | leave | progress | update | remove -> project_name autocomplete
    if (
      COLONIZATION_AUTOCOMPLETE_COMMANDS.has(interaction.commandName) &&
      focused.name === AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID
    ) {
      await respondWithColonizationProjects(interaction, query);
      return;
    }

    if (interaction.commandName !== AppSettings.BOT_WING_COMMAND_NAME) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    if (focused.name === AppSettings.INTERACTION_ACTIVITY_ID) {
      const platform = interaction.options.getString(
        AppSettings.INTERACTION_PLATFORM_ID,
      );
      const matches = searchActivities(query, platform, 25);
      await interaction.respond(
        matches.map((activity) => ({
          name: clampText(activity.name, 100),
          value: activity.value,
        })),
      );
      return;
    }

    if (focused.name === AppSettings.INTERACTION_SUB_ACTIVITY_ID) {
      const activityValue = interaction.options.getString(
        AppSettings.INTERACTION_ACTIVITY_ID,
      );
      const matches = searchSubActivities(activityValue, query, 25);
      await interaction.respond(
        matches.map((sub) => ({
          name: clampText(sub.name, 100),
          value: sub.value,
        })),
      );
      return;
    }

    if (focused.name === AppSettings.INTERACTION_WHEN_ID) {
      const suggestions = filterPresets(AppSettings.WING_WHEN_PRESETS, query);
      const trimmed = query.trim();
      if (trimmed) {
        const parsed = parseFriendlyWhenToHours(trimmed);
        if (parsed !== null && parsed <= AppSettings.MAXIMUM_HOURS_TEAM) {
          const preview =
            parsed === 0
              ? "Now (right away)"
              : `In ${formatHoursCompact(parsed)} (${trimmed})`;
          const alreadyListed = suggestions.some(
            (s) => s.value.toLowerCase() === trimmed.toLowerCase(),
          );
          if (!alreadyListed) {
            suggestions.unshift({
              name: clampText(preview, 100),
              value: clampText(trimmed, 100),
            });
          }
        }
      }
      await interaction.respond(suggestions.slice(0, 25));
      return;
    }

    if (focused.name === AppSettings.INTERACTION_DURATION_ID) {
      const suggestions = filterPresets(
        AppSettings.WING_DURATION_PRESETS,
        query,
      );
      const trimmed = query.trim();
      if (trimmed) {
        const parsed = parseFriendlyDurationToHours(trimmed);
        if (
          parsed !== null &&
          parsed > 0 &&
          parsed <= AppSettings.MAXIMUM_HOURS_TEAM
        ) {
          const preview = `${formatHoursCompact(parsed)} (${trimmed})`;
          const alreadyListed = suggestions.some(
            (s) => s.value.toLowerCase() === trimmed.toLowerCase(),
          );
          if (!alreadyListed) {
            suggestions.unshift({
              name: clampText(preview, 100),
              value: clampText(trimmed, 100),
            });
          }
        }
      }
      await interaction.respond(suggestions.slice(0, 25));
      return;
    }

    if (
      focused.name === AppSettings.INTERACTION_WING_COLONIZATION_PROJECT_ID
    ) {
      await respondWithColonizationProjects(interaction, query);
      return;
    }

    await interaction.respond([]);
  } catch (error: any) {
    // Stale autocomplete tokens (10062) happen frequently as users type quickly
    if (error?.code === 10062) {
      return;
    }
    console.error("Autocomplete error:", error);
  }
}

export default interactionAutocompleteHandler;
