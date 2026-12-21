export class AppSettings {
  // DEFAULT COMMAND VALUES
  static readonly GAME_NAME = "Elite Dangerous";
  static readonly DEFAULT_STAR_SYSTEM_NAME = "SOL";
  static readonly HOURS_TO_MILISEC = 60 * 60 * 1000; // 3600 seconds
  static readonly HELP_MESSAGE_DISMISS_TIMEOUT = 180 * 1000; // 3 Minutes
  static readonly ERROR_MESSAGE_DISMISS_TIMEOUT = 60 * 1000; // 1 Minute
  static readonly DEFAULT_REQUEST_TEAM_TIMEOUT = 10 * 60 * 1000; // 10 Minutes
  static readonly DEFAULT_RAVENCOLONIAL_TIMEOUT = 6 * 60 * 60 * 1000; // 6 Hours
  static readonly DEFAULT_EDSM_TRAFFIC_TIMEOUT = 60 * 60 * 1000; // 1 Hour
  static readonly DEFAULT_SYSTEM_INFO_CACHE_MAX_AGE_HOURS = 24;
  static readonly DEFAULT_HTTP_TIMEOUT_MS = 10 * 1000; // 10 Seconds
  static readonly RAVENCOLONIAL_HTTP_TIMEOUT_MS = 5 * 1000; // 5 Seconds
  static readonly AI_REQUEST_TIMEOUT_MS = 60 * 1000; // 60 Seconds
  static readonly PAGINATION_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 Minutes

  // Discord embed limits
  static readonly MAX_EMBED_FIELDS = 25;
  static readonly MAX_EMBED_FIELD_NAME_LENGTH = 256;
  static readonly MAX_EMBED_FIELD_VALUE_LENGTH = 1024;
  static readonly MAX_EMBED_DESCRIPTION_LENGTH = 4096;
  static readonly MAX_EMBED_TITLE_LENGTH = 256;

  static readonly DEFAULT_WHEN_VALUE = "Now";
  static readonly MAXIMUM_TEAM_SPOT = 40;
  static readonly MAXIMUM_HOURS_TEAM = 10;
  static readonly MAXIMUM_PEOPLE_INSTANCE = 40;
  static readonly DEFAULT_PC_GAME_VERSION = "Elite Dangerous Odyssey";
  static readonly DEFAULT_CONSOLE_GAME_VERSION = "Elite Dangerous Horizon 3.8";
  static readonly DEFAULT_TEAM_ACTIVITY = "Any";
  static readonly DEFAULT_TEAM_ACTIVITY_VALUE = "any";
  static readonly DEFAULT_TEAM_LOCATION = "Anywhere";
  static readonly DEFAULT_TEAM_DURATION = 1;
  static readonly DEFAULT_GAME_MODE = "open_play";
  static readonly DEFAULT_GAME_MODE_NAME = "Open Play";
  static readonly INVALID_DURATION_MESSAGE =
    "Duration should not exceed 10 hours";
  static readonly PC_WING_REQUEST_INTERACTION_TITLE = "PC Team + Wing Request";
  static readonly XBOX_WING_REQUEST_INTERACTION_TITLE = "XBOX Wing Request";
  static readonly PS_WING_REQUEST_INTERACTION_TITLE =
    "Play Station Wing Request";
  static readonly BOT_WING_DURATION_FIELD_NAME = "Team Until";
  static readonly BOT_WING_ADDITIONAL_FIELD_NAME = "Additional Info";

  // Explicit wing field name constants (single source of truth)
  static readonly WING_FIELD_PLATFORM = "Game Platform";
  static readonly WING_FIELD_GAME_VERSION = "Game Version";
  static readonly WING_FIELD_ACTIVITY = "What kind of mission/gameplay?";
  static readonly WING_FIELD_LOCATION = "Star System/Location";
  static readonly WING_FIELD_SPOTS = "Number of Space in Wing/Team Available";
  static readonly WING_FIELD_GAME_MODE = "Game Mode";
  static readonly WING_FIELD_WHEN = "When to join?";
  static readonly WING_FIELD_PLAYERS_JOINED = "Players Joined";

  static readonly BOT_WING_FIELDS: readonly string[] = [
    this.WING_FIELD_PLATFORM,
    this.WING_FIELD_GAME_VERSION,
    this.WING_FIELD_ACTIVITY,
    this.WING_FIELD_LOCATION,
    this.WING_FIELD_SPOTS,
    this.WING_FIELD_GAME_MODE,
    this.WING_FIELD_WHEN,
    this.WING_FIELD_PLAYERS_JOINED,
  ];

  // Interaction commands for the bot.
  static readonly BOT_WING_COMMAND_NAME = "wing";
  static readonly BOT_SYSTEM_FACTION_INFO_COMMAND_NAME = "systemfaction";
  static readonly BOT_SYSTEM_FACTION_HISTORY_COMMAND_NAME = "factionhistory";
  static readonly BOT_SYSTEM_TRAFFIC_COMMAND_NAME = "systemtraffic";
  static readonly BOT_ELITE_SERVER_TICK_INFO = "lastservertick";
  static readonly BOT_SYSTEM_DEATH_COMMAND_NAME = "systemdeath";
  static readonly BOT_HELP_COMMAND_NAME = "winghelp";
  static readonly BOT_PING_COMMAND_NAME = "ping";
  static readonly BOT_COLONIZATION_ADD_COMMAND_NAME = "colonization_add";
  static readonly BOT_COLONIZATION_REMOVE_COMMAND_NAME = "colonization_remove";
  static readonly INTERACTION_COLONIZATION_LIST_COMMAND_NAME =
    "colonization_list";
  static readonly BOT_COLONIZATION_PROGRESS_COMMAND_NAME =
    "colonization_progress";
  static readonly BOT_COLONIZATION_HELP_COMMAND_NAME = "colonization_help";
  static readonly BOT_COLONIZATION_LEAVE_COMMAND_NAME = "colonization_leave";
  static readonly BOT_ASK_AI_COMMAND_NAME = "ask";

  // Interaction field IDs
  static readonly INTERACTION_GAME_VERSION_ID = "game_version";
  static readonly INTERACTION_GAME_MODE_ID = "game_mode";
  static readonly INTERACTION_ACTIVITY_ID = "activity";
  static readonly INTERACTION_LOCATION_ID = "location";
  static readonly INTERACTION_SPOTS_ID = "spots";
  static readonly INTERACTION_DURATION_ID = "duration";
  static readonly INTERACTION_PLATFORM_ID = "platform";
  static readonly INTERACTION_WHEN_ID = "when";
  static readonly INTERACTION_DAY_NAME_ID = "day";
  static readonly INTERACTION_SYSTEM_NAME_ID = "system_name";
  static readonly INTERACTION_DISMISS_ID = "command_dismiss";
  static readonly INTERACTION_EXTRA_ID = "extra";
  static readonly INTERACTION_COLONIZATION_SYSTEM_NAME_ID = "system_name";
  static readonly INTERACTION_COLONIZATION_ARCHITECT_ID = "architect";
  static readonly INTERACTION_COLONIZATION_STARPORT_TYPE_ID = "starport_type";
  static readonly INTERACTION_COLONIZATION_IS_PRIMARY_PORT_ID =
    "is_primary_port";
  static readonly INTERACTION_COLONIZATION_SRV_SURVEY_LINK_ID =
    "ravencolonial_link";
  static readonly INTERACTION_COLONIZATION_PROJECT_NAME_ID = "project_name";
  static readonly INTERACTION_COLONIZATION_PROGRESS_ID = "progress";
  static readonly INTERACTION_COLONIZATION_NOTES_ID = "notes";
  static readonly INTERACTION_COLONIZATION_TIMELEFT_ID = "timeleft";
  static readonly INTERACTION_COLONIZATION_REFERENCE_SYSTEM_ID = "ref_sys";
  static readonly INTERACTION_COLONIZATION_PARTICIPATE_COMMAND_NAME =
    "colonization_join";
  static readonly INTERACTION_COLONIZATION_PROGRESS_COMMAND_NAME =
    "colonization_progress";
  static readonly INTERACTION_COLONIZATION_HELP_COMMAND_NAME =
    "colonization_help";
  static readonly INTERACTION_COLONIZATION_UPDATE_COMMAND_NAME =
    "colonization_update";

  // Interaction field description
  static readonly INTERACTION_FACTION_HISTROY_DESC =
    "Get the faction history for a system";
  static readonly INTERACTION_SYSTEM_NAME_DESC = "Elite Dangerous System Name";
  static readonly INTERACTION_HELP_DESC = "Need help to use this BOT?";
  static readonly INTERACTION_PING_DESC = "Check if the Bot is up and Running";
  static readonly INTERACTION_ASK_AI_QUESTION_ID = "question";
  static readonly INTERACTION_ASK_AI_QUESTION_DESC =
    "Your Elite Dangerous question for the AI";
  static readonly INTERACTION_DAY_DESC =
    "The day to get the faction history for";
  static readonly INTERACTION_ARCHITECT_DESC = "Name of the System Architect";
  static readonly INTERACTION_STARPORT_TYPE_DESC =
    "Starport type (Coriolis, Ocellus, ...)";
  static readonly INTERACTION_IS_PRIMARY_PORT_DESC =
    "Is it the primary starport of the system?";
  static readonly INTERACTION_SRV_SURVEY_LINK_DESC =
    "Link to the SRV Survey (if any)";
  static readonly INTERACTION_PROJECT_NAME_DESC =
    "Name of the colonization project";
  static readonly INTERACTION_PROGRESS_DESC =
    "Progress of the colonization (in %)";
  static readonly INTERACTION_NOTES_DESC =
    "Additional notes about the colonization";
  static readonly INTERACTION_COLONIZATION_SRV_SURVEY_LINK_DESC =
    "Link to the RavenColonial or any Link (if any)";
  static readonly INTERACTION_COLONIZATION_TIMELEFT_DESC =
    "Time left to complete the colonization (e.g. 3w 2d 5h, 0 for no deadline, default 4w)";
  static readonly INTERACTION_COLONIZATION_PROJECT_NAME_DESC =
    "Name of the colonization project (spaces converted to underscores)";
  static readonly INTERACTION_COLONIZATION_UPDATE_PROJECT_NAME_DESC =
    "Name of the colonization project to update";
  static readonly INTERACTION_COLONIZATION_ARCHITECT_DESC =
    "Name of the System Architect (in-game name)";
  static readonly INTERACTION_COLONIZATION_IS_PRIMARY_PORT_DESC =
    "Is it the primary starport of the system?";
  static readonly INTERACTION_COLONIZATION_PROGRESS_DESC =
    "Progress of the colonization (in %)";
  static readonly INTERACTION_COLONIZATION_NOTES_DESC =
    "Additional notes about the colonization (optional)";
  static readonly INTERACTION_COLONIZATION_REFERENCE_SYSTEM_NAME_DESC =
    "Reference System Name to filter the colonization projects";
  static readonly INTERACTION_COLONIZATION_STARPORT_TYPE_DESC =
    "Starport type (Coriolis, Ocellus, ...)";
  static readonly INTERACTION_COLONIZATION_REFERENCE_SYSTEM_DESC =
    "Reference System Name to sort colonization projects by distance";

  // Embed colors
  static readonly DEFAULT_EMBED_COLOR = 0xb3b3b3; // Grey
  static readonly EMBED_PC_COLOR = 0xff0000; // Red
  static readonly EMBED_PS_COLOR = 0x0066ff; // Blue
  static readonly EMBED_XBOX_COLOR = 0x00ff00; // Green

  // Platform values
  static readonly DEFAULT_PLATFORM = "pc";
  static readonly XBOX_PLATFORM = "xbox";
  static readonly PS_PLATFORM = "ps";

  // Validation Regex
  static readonly RAVEN_COLONIZATION_URL_REGEX =
    /https:\/\/ravencolonial\.com\/#(build|sys)=.+/i;

  static readonly INTERACTION_PLATFORM_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "PC", value: this.DEFAULT_PLATFORM },
    { name: "XBOX", value: this.XBOX_PLATFORM },
    { name: "Play Station", value: this.PS_PLATFORM },
  ];

  static readonly INTERACTION_GAME_VERSION_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Elite Dangerous Odyssey", value: "odyssey" },
    { name: "Elite Dangerous Horizon 4.0", value: "horizon_four_zero" },
    { name: "Elite Dangerous Horizon 3.8", value: "horizon_three_eight" },
    { name: "Elite Dangerous Beyond", value: "beyond" },
    { name: "Elite Dangerous any", value: "any" },
  ];

  // Odyssey specific activities
  static readonly ODYSSEY_SPECIFIC_ACTIVITY: readonly string[] = [
    "cz_g",
    "ground_stuffs",
  ];

  static readonly INTERACTION_ACTIVITY_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Xeno Hunting", value: "xeno_hunting" },
    { name: "AX Conflict Zone", value: "ax_conflict_zone" },
    { name: "Bounty Hunting", value: "bounty_hunting" },
    { name: "Conflict Zone (Space)", value: "cz_s" },
    { name: "Conflict Zone (Ground)", value: "cz_g" },
    { name: "Ground Stuffs", value: "ground_stuffs" },
    { name: "Trading", value: "trading" },
    { name: "Mining", value: "mining" },
    { name: "Community Goal", value: "cg" },
    { name: "PVP", value: "pvp" },
    { name: "Smuggling", value: "smuggling" },
    { name: "Exploration", value: "exploration" },
    { name: "CQC", value: "cqc" },
    { name: "Help", value: "help" },
    { name: "Any", value: "any" },
  ];

  static readonly INTERACTION_GAME_MODE_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Open Play", value: "open_play" },
    { name: "Fatherhood PG", value: "tf_pg" },
    { name: "Anti-Xeno Initiative", value: "axin_pg" },
    { name: "My PG", value: "own_pg" },
  ];

  static readonly INTERACTION_SPOTS_CHOICES: Array<InteractionChoices<number>> =
    [
      { name: "Infinite", value: 40 },
      { name: "8", value: 8 },
      { name: "7", value: 7 },
      { name: "6", value: 6 },
      { name: "5", value: 5 },
      { name: "4", value: 4 },
      { name: "3", value: 3 },
      { name: "2", value: 2 },
      { name: "1", value: 1 },
    ];

  static readonly INTERACTION_COLONIZATION_STARPORT_TYPE_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Starport (T3)", value: "t3_starport_t3" },
    { name: "Starport (T2)", value: "t2_starport_t2" },
    { name: "Outpost (T1)", value: "t1_outpost" },
    { name: "Installation (T2)", value: "t2_installation" },
    { name: "Installation (T1)", value: "t1_installation" },
    { name: "Surface Port (T3)", value: "t3_surface_port" },
    { name: "Surface Hub (T2)", value: "t2_hub" },
    { name: "Surface Outpost (T1)", value: "t1_surface_outpost" },
    { name: "Settlement (T2)", value: "t2_settlement" },
    { name: "Settlement (T1)", value: "t1_settlement" },
  ];

  // Buttons customIDs
  static readonly BUTTON_JOIN_ID = "button_join";
  static readonly BUTTON_DISMISS_ID = "button_dismiss";
  static readonly BUTTON_LEAVE_TEAM_ID = "command_leave_team";
  static readonly BUTTON_ACCEPT_REQUEST_ID = "accept_request";
  static readonly BUTTON_REJECT_REQUEST_ID = "reject_request";
  static readonly BUTTON_DELETE_ACCEPT_MESSAGE = "delete_accept_message";
  static readonly BUTTON_NEXT_COLONIZATION_LIST_ID = "next_colonization_list";
  static readonly BUTTON_PREV_COLONIZATION_LIST_ID = "prev_colonization_list";
  static readonly BUTTON_COLONIZATION_SELECT_PREFIX = "colonization_list_select";

  // Button Labels corresponding to CustomIDs.
  static readonly BUTTON_JOIN_LABEL = "Request Team Invite";
  static readonly BUTTON_DELETE_LABEL = "Delete";
  static readonly BUTTON_DISMISS_LABEL = "Dismiss";
  static readonly BUTTON_LEAVE_TEAM_LABEL = "Leave Team";
  static readonly BUTTON_ACCEPT_REQUEST_LABEL = "Accept Request";
  static readonly BUTTON_REJECT_REQUEST_LABEL = "Decline/Cancel Request";
  static readonly BUTTON_DELETE_ACCEPT_MESSAGE_LABEL = "Delete Message";
  static readonly BUTTON_NEXT_COLONIZATION_LIST_LABEL = "Next";
  static readonly BUTTON_PREV_COLONIZATION_LIST_LABEL = "Previous";

  // API Urls
  static readonly BOT_SYSTEM_FACTION_FETCH_URL =
    "https://www.edsm.net/api-system-v1/factions";
  static readonly BOT_SYSTEM_DEATHS_INFO_FETCH_URL =
    "https://www.edsm.net/api-system-v1/deaths";
  static readonly BOT_SYSTEM_TRAFFIC_FETCH_URL =
    "https://www.edsm.net/api-system-v1/traffic";
  static readonly BOT_ELITE_SERVER_FETCH_URL =
    "https://www.edsm.net/api-status-v1/elite-server";
  static readonly BOT_SYSTEM_INFO_FETCH_URL =
    "https://www.edsm.net/api-v1/system";
  static readonly BOT_INARA_SYSTEM_SEARCH_URL =
    "https://inara.cz/elite/starsystems/?search=";
  static readonly BOT_ELITE_BGS_TICKS_URL =
    "https://elitebgs.app/api/ebgs/v5/ticks";
  static readonly BOT_RAVENCOLONIAL_DETAIL_FETCH_URL =
    "https://ravencolonial100-awcbdvabgze4c5cq.canadacentral-01.azurewebsites.net/api/project/";
  static readonly RAVENCOLONIAL_DEFAULT_URL =
    "https://ravencolonial.com/#sys=";

  // Headers for GET API Requests (no Content-Type — mimics curl exactly, passes Cloudflare)
  static readonly BOT_HEADER = {
    "User-Agent": "curl/8.14.1",
    Accept: "*/*",
  };
  static readonly BOT_REAL_BROWSER_HEADERS = {
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  };
  static readonly SYSTEM_TIMELINE: readonly string[] = [
    "Today",
    "This Week",
    "All Time",
  ];

  /// BOT REPLY VALUES
  static readonly BOT_ELITE_SERVER_TICK_INFO_TITLE = "Elite Last Server Tick";
  static readonly BOT_HELP_REPLY_TITLE = "How to use, Check example.";
  static readonly BOT_HELP_REPLY_FOOTER_NOTE =
    "Note: Messages may get deleted on bot restart";
  static readonly BOT_PING_REPLY = "Bots never sleep";

  // Available Game Versions
  static readonly ELITE_DANGEROUS_ODYSSEY = "odyssey";
  static readonly ELITE_DANGEROUS_HORIZON_4_0 = "horizon_four_zero";
  static readonly ELITE_DANGEROUS_HORIZON_3_8 = "horizon_three_eight";
  static readonly ELITE_DANGEROUS_BEYOND = "beyond";
  static readonly ELITE_DANGEROUS_ANY = "any";

  // When BOT_HELP_COMMAND_NAME is used.
  // These are the fields of embedded messages sent on reply
  static readonly BOT_HELP_FIELD_TITLE: readonly string[] = ["Command"];
  static readonly BOT_HELP_EXTRA_FIELDS: readonly string[] = [
    this.BOT_WING_DURATION_FIELD_NAME,
  ];
  static readonly BOT_HELP_COMMAND_REPLY_FIELD_VALUES: readonly string[] = [
    `Use **/${this.BOT_WING_COMMAND_NAME}**`,
    "PC, PS, XBOX",
    "Odyssey, Horizon 4.0, Horizon 3.8, ED Beyond",
    "Mining, Bounty Hunting, etc...",
    "SOL",
    "2 Spots",
    "Open Play or Private Group",
    "25 (25 minutes from now)",
    "YourName\nPlayer1...",
    "1.5 (1 hour and 30 minutes)",
  ];
}

interface InteractionChoices<T> {
  name: string;
  value: T;
}

export type { InteractionChoices };
