import {
  ActionRowBuilder,
  ButtonBuilder,
  ChatInputCommandInteraction,
  CommandInteraction,
} from "discord.js";
import { clampText } from "../../../utils/embedUtils";
import { AppSettings } from "../../../utils/settings";
import getEpochTimeAfterHours from "../../../utils/timestamp";
import embedMessage from "../../embeded_message";
import deleteInteraction from "../utils/deleteInteractions";
import isValidDuration from "../utils/durationValidation";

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
 * Creates a new Team/Wing Request.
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

  const chatInputInteraction = interaction as ChatInputCommandInteraction;
  const options = chatInputInteraction.options;

  const platformValue =
    (options.get(AppSettings.INTERACTION_PLATFORM_ID)?.value as string) ??
    AppSettings.DEFAULT_PLATFORM;
  const platformName = getPlatformName(platformValue);

  const activityValue =
    (options.get(AppSettings.INTERACTION_ACTIVITY_ID)?.value as string) ??
    AppSettings.DEFAULT_TEAM_ACTIVITY_VALUE;
  const activityName = getActivityName(platformValue, activityValue);

  const location = clampText(
    (options.get(AppSettings.INTERACTION_LOCATION_ID)?.value as string) ??
      AppSettings.DEFAULT_TEAM_LOCATION,
    AppSettings.MAX_EMBED_FIELD_VALUE_LENGTH,
    AppSettings.DEFAULT_TEAM_LOCATION,
  );

  const rawSpots = options.get(AppSettings.INTERACTION_SPOTS_ID)?.value;
  let spots =
    rawSpots !== undefined && rawSpots !== null
      ? Number(rawSpots)
      : activityValue === "ax_conflict_zone"
        ? AppSettings.MAXIMUM_PEOPLE_INSTANCE
        : AppSettings.MAXIMUM_TEAM_SPOT;

  if (!Number.isFinite(spots) || spots < 1) {
    spots = 1;
  } else if (
    activityValue !== "cqc" &&
    activityValue !== "ax_conflict_zone" &&
    spots > AppSettings.MAXIMUM_TEAM_SPOT
  ) {
    spots = AppSettings.MAXIMUM_TEAM_SPOT;
  } else {
    spots = Math.floor(spots);
  }

  const gameModeValue =
    (options.get(AppSettings.INTERACTION_GAME_MODE_ID)?.value as string) ??
    AppSettings.DEFAULT_GAME_MODE;
  const gameModeName = getGameModeName(gameModeValue, nickName);

  const gameVersionValue = options.get(AppSettings.INTERACTION_GAME_VERSION_ID)
    ?.value as string | undefined;
  const gameVersionName = getGameVersionName(platformValue, gameVersionValue);

  const rawDuration = options.get(AppSettings.INTERACTION_DURATION_ID)?.value;
  const rawWhen = options.get(AppSettings.INTERACTION_WHEN_ID)?.value;

  const durationInput =
    rawDuration !== undefined && rawDuration !== null
      ? Number(rawDuration)
      : AppSettings.DEFAULT_TEAM_DURATION;
  const whenInput =
    rawWhen !== undefined && rawWhen !== null ? Number(rawWhen) : 0;

  if (!Number.isFinite(durationInput) || durationInput <= 0) {
    await interaction.editReply({
      content: "Duration must be a positive number.",
    });
    return;
  }

  if (!Number.isFinite(whenInput) || whenInput < 0) {
    await interaction.editReply({
      content: "Start time (`when`) must be zero or a positive number.",
    });
    return;
  }

  // Convert individual inputs > 10 from minutes to hours ONCE before validation
  const duration = normalizeHoursInput(durationInput);
  const when = normalizeHoursInput(whenInput);

  if (
    !(await isValidDuration(interaction, duration)) ||
    !(await isValidDuration(interaction, when)) ||
    !(await isValidDuration(
      interaction,
      duration + when,
      AppSettings.INVALID_DURATION_MESSAGE,
    ))
  ) {
    return;
  }

  const additionalInfo =
    options.get(AppSettings.INTERACTION_EXTRA_ID)?.value?.toString().trim() ??
    "";

  // Always clone headings so shared AppSettings.BOT_WING_FIELDS is never mutated
  const fieldHeadings = [...listFieldHeading];
  const fieldValues: (string | number | boolean)[] = [
    platformName,
    gameVersionName,
    activityName,
    location,
    spots,
    gameModeName,
    when === 0
      ? AppSettings.DEFAULT_WHEN_VALUE
      : `<t:${getEpochTimeAfterHours(when)}:T>`,
    `${interaction.user}`,
  ];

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

  embeddedMessage.addFields({
    name: AppSettings.BOT_WING_DURATION_FIELD_NAME,
    value: `<t:${getEpochTimeAfterHours(duration + when)}:T>`,
  });
  embeddedMessage.setFooter({ text: "Posted at" });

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
 * Resolves the display name of an activity, defaulting Odyssey-only activities
 * back to "Any" on console platforms.
 */
export function getActivityName(
  platform: string,
  activityValue: string,
): string {
  const isConsole =
    platform === AppSettings.XBOX_PLATFORM ||
    platform === AppSettings.PS_PLATFORM;

  if (isConsole && AppSettings.ODYSSEY_SPECIFIC_ACTIVITY.includes(activityValue)) {
    return AppSettings.DEFAULT_TEAM_ACTIVITY;
  }

  return (
    AppSettings.INTERACTION_ACTIVITY_CHOICES.find(
      (activity) => activity.value === activityValue,
    )?.name ?? AppSettings.DEFAULT_TEAM_ACTIVITY
  );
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
