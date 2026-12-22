import {
  ActionRowBuilder,
  ButtonBuilder,
  ChatInputCommandInteraction,
  CommandInteraction,
} from "discord.js";
import {
  findActivity,
  isActivityAvailableOnPlatform,
  resolveActivitySpots,
  resolveSubActivityName,
} from "../../../utils/activities";
import { clampText } from "../../../utils/embedUtils";
import {
  parseFriendlyDurationToHours,
  parseFriendlyWhenToHours,
} from "../../../utils/helpers";
import { AppSettings } from "../../../utils/settings";
import getEpochTimeAfterHours from "../../../utils/timestamp";
import embedMessage from "../../embeded_message";
import deleteInteraction from "../utils/deleteInteractions";
import isValidDuration from "../utils/durationValidation";
import {
  getCachedLastTick,
  getColonizationProjectSummary,
  getSystemIntelSummary,
} from "../utils/wingEnrichments";

/**
 * Converts numeric time inputs > MAXIMUM_HOURS_TEAM (10) from minutes to hours.
 */
export function normalizeHoursInput(rawValue: number): number {
  const rounded = Number(rawValue.toFixed(2));
  if (rounded > AppSettings.MAXIMUM_HOURS_TEAM) {
    return rounded / 60;
  }
  return rounded;
}

/**
 * Creates a new Team/Wing Request with autocomplete activity metadata,
 * dynamic spot defaults/caps, console gating notes, and non-blocking enrichments.
 */
async function wingInteraction(
  interaction: CommandInteraction,
  listFieldHeading: readonly string[],
  nickName: string,
  buttons: ActionRowBuilder<ButtonBuilder>,
): Promise<void> {
  await interaction.deferReply().catch((err) => {
    console.error("Error in wing interaction deferReply:", err);
  });

  const options = (interaction as ChatInputCommandInteraction).options;

  const platformValue =
    (options.get(AppSettings.INTERACTION_PLATFORM_ID)?.value as string) ??
    AppSettings.DEFAULT_PLATFORM;
  const platformName = getPlatformName(platformValue);

  const rawActivity = (
    options.get(AppSettings.INTERACTION_ACTIVITY_ID)?.value as
      | string
      | undefined
  )?.trim();
  const matchedActivity = findActivity(
    rawActivity || AppSettings.DEFAULT_TEAM_ACTIVITY_VALUE,
  );

  const unavailableOnConsole = Boolean(
    matchedActivity &&
      !isActivityAvailableOnPlatform(matchedActivity, platformValue),
  );

  const activityName = rawActivity
    ? getActivityName(platformValue, rawActivity)
    : AppSettings.DEFAULT_TEAM_ACTIVITY;

  const effectiveActivity = unavailableOnConsole ? undefined : matchedActivity;

  const rawSubActivity =
    (
      options.get(AppSettings.INTERACTION_SUB_ACTIVITY_ID)?.value as
        | string
        | undefined
    )?.trim() ?? "";
  const subActivityName = rawSubActivity
    ? resolveSubActivityName(effectiveActivity, rawSubActivity)
    : "";

  const difficultyValue = options.get(AppSettings.INTERACTION_DIFFICULTY_ID)
    ?.value as string | undefined;
  const difficultyName = difficultyValue
    ? AppSettings.INTERACTION_DIFFICULTY_CHOICES.find(
        (d) => d.value === difficultyValue,
      )?.name ?? difficultyValue
    : "";

  const rawColonizationProject =
    (
      options.get(AppSettings.INTERACTION_WING_COLONIZATION_PROJECT_ID)
        ?.value as string | undefined
    )?.trim() ?? "";

  const rawLocation = (
    options.get(AppSettings.INTERACTION_LOCATION_ID)?.value as
      | string
      | undefined
  )?.trim();

  const rawSpots = options.get(AppSettings.INTERACTION_SPOTS_ID)?.value;
  const spots = resolveActivitySpots(
    effectiveActivity,
    rawSpots !== undefined && rawSpots !== null ? Number(rawSpots) : null,
  );

  const gameModeValue =
    (options.get(AppSettings.INTERACTION_GAME_MODE_ID)?.value as string) ??
    AppSettings.DEFAULT_GAME_MODE;
  const gameModeName = getGameModeName(gameModeValue, nickName);

  const gameVersionValue = options.get(AppSettings.INTERACTION_GAME_VERSION_ID)
    ?.value as string | undefined;
  const gameVersionName = getGameVersionName(platformValue, gameVersionValue);

  const rawDuration = options.get(AppSettings.INTERACTION_DURATION_ID)?.value;
  const rawWhen = options.get(AppSettings.INTERACTION_WHEN_ID)?.value;

  let duration: number;
  if (rawDuration === undefined || rawDuration === null || rawDuration === "") {
    duration = AppSettings.DEFAULT_TEAM_DURATION;
  } else if (typeof rawDuration === "number") {
    duration = normalizeHoursInput(rawDuration);
  } else {
    const parsed = parseFriendlyDurationToHours(String(rawDuration));
    if (parsed === null || parsed <= 0) {
      await interaction.editReply({
        content:
          `I couldn't understand the play time **"${rawDuration}"**.\n` +
          "Try picking one from the dropdown, or type something like `30m`, `1h`, `1h 30m`, or `2 hours`.",
      });
      return;
    }
    duration = parsed;
  }

  let when: number;
  if (rawWhen === undefined || rawWhen === null || rawWhen === "") {
    when = 0;
  } else if (typeof rawWhen === "number") {
    when = normalizeHoursInput(rawWhen);
  } else {
    const parsed = parseFriendlyWhenToHours(String(rawWhen));
    if (parsed === null || parsed < 0) {
      await interaction.editReply({
        content:
          `I couldn't understand the start time **"${rawWhen}"**.\n` +
          "Try picking one from the dropdown, or type `now`, `30m`, `1h 30m`, or a UTC time like `20:00 UTC`.",
      });
      return;
    }
    when = parsed;
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    await interaction.editReply({
      content: "Play time (`duration`) must be greater than zero (e.g. `30m`, `1h`, `2 hours`).",
    });
    return;
  }

  if (!Number.isFinite(when) || when < 0) {
    await interaction.editReply({
      content: "Start time (`when`) can't be in the past. Leave it blank for **Now**, or try `30m` or `1h`.",
    });
    return;
  }

  if (
    !(await isValidDuration(
      interaction,
      duration,
      `Play time can't be more than ${AppSettings.MAXIMUM_HOURS_TEAM} hours. Try something like \`1h\`, \`2h 30m\`, or \`4 hours\`.`,
    )) ||
    !(await isValidDuration(
      interaction,
      when,
      `You can only schedule a team up to ${AppSettings.MAXIMUM_HOURS_TEAM} hours ahead. Try \`now\`, \`30m\`, or \`2h\`.`,
    )) ||
    !(await isValidDuration(
      interaction,
      duration + when,
      AppSettings.INVALID_DURATION_MESSAGE,
    ))
  ) {
    return;
  }

  // Resolve colonization project first if provided (it can auto-fill `location`)
  const colonizationSummary = rawColonizationProject
    ? await getColonizationProjectSummary(rawColonizationProject)
    : null;

  const effectiveLocation =
    rawLocation ||
    colonizationSummary?.systemName ||
    AppSettings.DEFAULT_TEAM_LOCATION;

  const enrichments = effectiveActivity?.enrichments ?? [];
  const [systemIntel, lastTick] = await Promise.all([
    enrichments.includes("system_intel")
      ? getSystemIntelSummary(effectiveLocation)
      : Promise.resolve(null),
    enrichments.includes("bgs_tick")
      ? getCachedLastTick()
      : Promise.resolve(null),
  ]);

  const location = clampText(
    effectiveLocation,
    AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
    AppSettings.DEFAULT_TEAM_LOCATION,
  );

  const additionalInfo =
    options.get(AppSettings.INTERACTION_EXTRA_ID)?.value?.toString().trim() ??
    "";

  const startEpoch = when === 0 ? null : getEpochTimeAfterHours(when);
  const endEpoch = getEpochTimeAfterHours(duration + when);

  // Always clone headings so shared AppSettings.BOT_WING_FIELDS is never mutated
  const fieldHeadings = [...listFieldHeading];
  const fieldValues: (string | number | boolean)[] = [
    platformName,
    gameVersionName,
    clampText(activityName, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
    location,
    spots,
    gameModeName,
    startEpoch === null
      ? AppSettings.DEFAULT_WHEN_VALUE
      : `<t:${startEpoch}:t> (<t:${startEpoch}:R>)`,
    `${interaction.user}`,
  ];

  if (subActivityName) {
    fieldHeadings.push(AppSettings.WING_FIELD_SUB_ACTIVITY);
    fieldValues.push(
      clampText(subActivityName, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
    );
  }

  if (difficultyName) {
    fieldHeadings.push(AppSettings.WING_FIELD_DIFFICULTY);
    fieldValues.push(difficultyName);
  }

  if (colonizationSummary) {
    fieldHeadings.push(AppSettings.WING_FIELD_COLONIZATION_PROJECT);
    fieldValues.push(
      clampText(
        colonizationSummary.fieldValue,
        AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
      ),
    );
  }

  if (systemIntel) {
    fieldHeadings.push(AppSettings.WING_FIELD_SYSTEM_INTEL);
    fieldValues.push(
      clampText(systemIntel, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
    );
  }

  if (lastTick) {
    const tickMs = Date.parse(lastTick.time);
    if (Number.isFinite(tickMs)) {
      fieldHeadings.push(AppSettings.WING_FIELD_LAST_TICK);
      fieldValues.push(`<t:${Math.floor(tickMs / 1000)}:R>`);
    }
  }

  if (additionalInfo !== "") {
    fieldHeadings.push(AppSettings.BOT_WING_ADDITIONAL_FIELD_NAME);
    fieldValues.push(
      clampText(additionalInfo, AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH),
    );
  }

  const title = getWingMessageTitle(platformValue);
  const embeddedMessage = embedMessage(
    title,
    fieldHeadings,
    fieldValues,
    nickName,
    false,
    platformValue,
  );

  if (unavailableOnConsole && matchedActivity) {
    embeddedMessage.setDescription(
      `*Note: **${matchedActivity.name}** is only available on PC (Live 4.0 / Odyssey); activity defaulted to **${AppSettings.DEFAULT_TEAM_ACTIVITY}**.*`,
    );
  }

  embeddedMessage.addFields({
    name: AppSettings.BOT_WING_DURATION_FIELD_NAME,
    value: `<t:${endEpoch}:t> (<t:${endEpoch}:R>)`,
  });
  embeddedMessage.setFooter({
    text: "Auto-removes when the session ends • Posted",
  });

  await interaction
    .editReply({
      embeds: [embeddedMessage],
      components: [buttons],
    })
    .catch((err) => {
      console.error("Error in Wing interaction reply:", err);
    });

  deleteInteraction(
    interaction,
    AppSettings.HOURS_TO_MILISEC * (duration + when),
  );
}

export function getPlatformName(platformValue: string): string {
  return (
    AppSettings.INTERACTION_PLATFORM_CHOICES.find(
      (choice) => choice.value === platformValue,
    )?.name ?? AppSettings.DEFAULT_PLATFORM.toUpperCase()
  );
}

export function getGameModeName(
  gameModeValue: string,
  nickName: string,
): string {
  if (gameModeValue === "own_pg") {
    return `${nickName} Private Group`;
  }
  return (
    AppSettings.INTERACTION_GAME_MODE_CHOICES.find(
      (choice) => choice.value === gameModeValue,
    )?.name ?? gameModeValue
  );
}

/**
 * Resolves the display name of an activity:
 * - Known Live 4.0 / Odyssey activities fall back to "Any" on console platforms.
 * - Custom free-text activities are preserved verbatim.
 */
export function getActivityName(
  platform: string,
  activityValue: string,
): string {
  const trimmed = activityValue.trim();
  if (!trimmed) {
    return AppSettings.DEFAULT_TEAM_ACTIVITY;
  }

  const matched = findActivity(trimmed);
  if (!matched) {
    return trimmed;
  }

  if (!isActivityAvailableOnPlatform(matched, platform)) {
    return AppSettings.DEFAULT_TEAM_ACTIVITY;
  }

  return matched.name;
}

/**
 * Resolves the game version display name, defaulting console Odyssey / Horizon 4.0
 * (or unspecified console version) to Horizon 3.8.
 */
export function getGameVersionName(
  platform: string,
  gameVersionValue?: string,
): string {
  const isConsole =
    platform === AppSettings.XBOX_PLATFORM ||
    platform === AppSettings.PS_PLATFORM;

  if (isConsole) {
    const unsupportedOnConsole =
      !gameVersionValue ||
      gameVersionValue === AppSettings.ELITE_DANGEROUS_ODYSSEY ||
      gameVersionValue === AppSettings.ELITE_DANGEROUS_HORIZON_4_0;

    if (unsupportedOnConsole) {
      return AppSettings.DEFAULT_CONSOLE_GAME_VERSION;
    }
  }

  if (!gameVersionValue) {
    return AppSettings.DEFAULT_PC_GAME_VERSION;
  }

  return (
    AppSettings.INTERACTION_GAME_VERSION_CHOICES.find(
      (version) => version.value === gameVersionValue,
    )?.name ??
    (isConsole
      ? AppSettings.DEFAULT_CONSOLE_GAME_VERSION
      : AppSettings.DEFAULT_PC_GAME_VERSION)
  );
}

export function getWingMessageTitle(platform: string): string {
  switch (platform) {
    case AppSettings.DEFAULT_PLATFORM:
      return AppSettings.PC_WING_REQUEST_INTERACTION_TITLE;
    case AppSettings.XBOX_PLATFORM:
      return AppSettings.XBOX_WING_REQUEST_INTERACTION_TITLE;
    case AppSettings.PS_PLATFORM:
      return AppSettings.PS_WING_REQUEST_INTERACTION_TITLE;
    default:
      return AppSettings.PC_WING_REQUEST_INTERACTION_TITLE;
  }
}

export default wingInteraction;
