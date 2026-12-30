import { Client, ApplicationCommandOptionType, ApplicationCommandDataResolvable, InteractionContextType } from "discord.js";
import CommandLocalizations from "../utils/localization";
import { AppSettings } from "../utils/settings";

/**
 * Args:
 *   client: Discord Client
 * Returns:
 *   void
 * Description:
 *   Sets the commands for the bot
 */

async function setCommands(client: Client) {
  // If client application is null, return.
  // Log the error to the console with client
  if (client.application == null) {
    console.error("ClientApplication null, client: ", client);
    return;
  }

  // get the application commands
  const commands = client.application.commands;

  // If the commands are null, return.
  // Log the error to the console with client.application
  if (commands == null) {
    console.error(
      "Application Commands null, application: ",
      client.application,
    );
    return;
  }

  const commandData: ApplicationCommandDataResolvable[] = [
    {
      name: AppSettings.BOT_WING_COMMAND_NAME,
      contexts: [InteractionContextType.Guild],
      description: CommandLocalizations.LOOKING_FOR_TEAM_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.LOOKING_FOR_TEAM_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_PLATFORM_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_PLATFORM_DESCRIPTION["en-US"],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_PLATFORM_DESCRIPTION,
          required: true,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_PLATFORM_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_ACTIVITY_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_ACTIVITY_DESCRIPTION["en-US"],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_ACTIVITY_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
        {
          name: AppSettings.INTERACTION_LOCATION_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_LOCATION_DESCRIPTION["en-US"],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_LOCATION_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_WHEN_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_WHEN_DESCRIPTION["en-US"],
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
        {
          name: AppSettings.INTERACTION_DURATION_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_DURATION_DESCRIPTION["en-US"],
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
        {
          name: AppSettings.INTERACTION_SPOTS_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_SPOTS_DESCRIPTION["en-US"],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_SPOTS_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.Number,
          choices: AppSettings.INTERACTION_SPOTS_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_GAME_MODE_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_GAME_MODE_DESCRIPTION[
              "en-US"
            ],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_GAME_MODE_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_GAME_MODE_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_EXTRA_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_EXTRA_DESCRIPTION["en-US"],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_EXTRA_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_SUB_ACTIVITY_ID,
          description: AppSettings.INTERACTION_SUB_ACTIVITY_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
        {
          name: AppSettings.INTERACTION_DIFFICULTY_ID,
          description: AppSettings.INTERACTION_DIFFICULTY_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_DIFFICULTY_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_GAME_VERSION_ID,
          description:
            CommandLocalizations.LOOKING_FOR_TEAM_GAME_VERSION_DESCRIPTION[
              "en-US"
            ],
          description_localizations:
            CommandLocalizations.LOOKING_FOR_TEAM_GAME_VERSION_DESCRIPTION,
          required: false,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_GAME_VERSION_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_WING_COLONIZATION_PROJECT_ID,
          description: AppSettings.INTERACTION_WING_COLONIZATION_PROJECT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.BOT_SYSTEM_FACTION_INFO_COMMAND_NAME,
      description: CommandLocalizations.SYTEM_FACTION_INFO_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.SYTEM_FACTION_INFO_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_COLONIZATION_ADD_COMMAND_NAME,
      description: CommandLocalizations.COLONIZATION_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 80,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID,
          description: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_ID,
          description:
            AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_TIMELEFT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_TIMELEFT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
          description:
            AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_DESC,
          required: false,
          type: ApplicationCommandOptionType.Boolean,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROGRESS_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROGRESS_DESC,
          required: false,
          type: ApplicationCommandOptionType.Number,
          min_value: 0,
          max_value: 100,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_NOTES_ID,
          description: AppSettings.INTERACTION_COLONIZATION_NOTES_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_COLONIZATION_REMOVE_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_REMOVE_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_REMOVE_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 80,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.BOT_COLONIZATION_LEAVE_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_LEAVE_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_LEAVE_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 80,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.INTERACTION_COLONIZATION_LIST_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_LIST_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_LIST_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_DESC,
          required: false,
          type: ApplicationCommandOptionType.Boolean,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID,
          description: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_REFERENCE_SYSTEM_ID,
          description: AppSettings.INTERACTION_COLONIZATION_REFERENCE_SYSTEM_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_COLONIZATION_PROGRESS_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_PROGRESS_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_PROGRESS_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 80,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.INTERACTION_COLONIZATION_PARTICIPATE_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_PARTICIPATE_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_PARTICIPATE_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 80,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.INTERACTION_COLONIZATION_UPDATE_COMMAND_NAME,
      description:
        CommandLocalizations.COLONIZATION_UPDATE_BOT_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.COLONIZATION_UPDATE_BOT_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROJECT_NAME_ID,
          description:
            AppSettings.INTERACTION_COLONIZATION_UPDATE_PROJECT_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_ID,
          description: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          choices: AppSettings.INTERACTION_COLONIZATION_STARPORT_TYPE_CHOICES,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_ID,
          description: AppSettings.INTERACTION_COLONIZATION_SRV_SURVEY_LINK_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_TIMELEFT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_TIMELEFT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_ARCHITECT_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID,
          description: AppSettings.INTERACTION_COLONIZATION_IS_PRIMARY_PORT_DESC,
          required: false,
          type: ApplicationCommandOptionType.Boolean,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_PROGRESS_ID,
          description: AppSettings.INTERACTION_COLONIZATION_PROGRESS_DESC,
          required: false,
          type: ApplicationCommandOptionType.Number,
          min_value: 0,
          max_value: 100,
        },
        {
          name: AppSettings.INTERACTION_COLONIZATION_NOTES_ID,
          description: AppSettings.INTERACTION_COLONIZATION_NOTES_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_SYSTEM_FACTION_HISTORY_COMMAND_NAME,
      description: AppSettings.INTERACTION_FACTION_HISTROY_DESC,
      options: [
        {
          name: AppSettings.INTERACTION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
        },
        {
          name: AppSettings.INTERACTION_DAY_NAME_ID,
          description: AppSettings.INTERACTION_DAY_DESC,
          required: false,
          type: ApplicationCommandOptionType.Number,
          min_value: 1,
          max_value: 100,
        },
      ],
    },
    {
      name: AppSettings.BOT_COLONIZATION_HELP_COMMAND_NAME,
      description: AppSettings.INTERACTION_HELP_DESC,
      description_localizations:
        CommandLocalizations.LOOKING_FOR_TEAM_HELP_DESCRIPTION,
    },
    {
      name: AppSettings.BOT_ELITE_SERVER_TICK_INFO,
      description:
        CommandLocalizations.ELITE_SERVER_TICK_INFO_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.ELITE_SERVER_TICK_INFO_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_TICK_SYSTEM_NAME_DESC,
          required: false,
          type: ApplicationCommandOptionType.String,
          autocomplete: true,
        },
      ],
    },
    {
      name: AppSettings.BOT_SYSTEM_TRAFFIC_COMMAND_NAME,
      description:
        CommandLocalizations.SYSTEM_TRAFFIC_INFO_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.SYSTEM_TRAFFIC_INFO_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_SYSTEM_DEATH_COMMAND_NAME,
      description: CommandLocalizations.SYSTEM_DEATH_INFO_DESCRIPTION["en-US"],
      description_localizations:
        CommandLocalizations.SYSTEM_DEATH_INFO_DESCRIPTION,
      options: [
        {
          name: AppSettings.INTERACTION_SYSTEM_NAME_ID,
          description: AppSettings.INTERACTION_SYSTEM_NAME_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
        },
      ],
    },
    {
      name: AppSettings.BOT_MAIN_HELP_COMMAND_NAME,
      description: AppSettings.INTERACTION_MAIN_HELP_DESC,
    },
    {
      name: AppSettings.BOT_HELP_COMMAND_NAME,
      description: AppSettings.INTERACTION_HELP_DESC,
      description_localizations:
        CommandLocalizations.LOOKING_FOR_TEAM_HELP_DESCRIPTION,
    },
    {
      name: AppSettings.BOT_PING_COMMAND_NAME,
      description: AppSettings.INTERACTION_PING_DESC,
      description_localizations:
        CommandLocalizations.LOOKING_FOR_TEAM_PING_DESCRIPTION,
    },
    {
      name: AppSettings.BOT_ASK_AI_COMMAND_NAME,
      description: "Ask an Elite Dangerous question (guides, live ticks, systems, & web)",
      options: [
        {
          name: AppSettings.INTERACTION_ASK_AI_QUESTION_ID,
          description: AppSettings.INTERACTION_ASK_AI_QUESTION_DESC,
          required: true,
          type: ApplicationCommandOptionType.String,
          max_length: 500,
        },
      ],
    }
  ];

  try {
    await commands.set(commandData);
    console.log("Commands successfully registered.");
  } catch (error) {
    console.error("Error setting commands: ", error);
  }
}

export default setCommands;
