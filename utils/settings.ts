import { ACTIVITY_REGISTRY } from "./activities";

export class AppSettings {
  // DEFAULT COMMAND VALUES
  static readonly GAME_NAME = "Elite Dangerous";
  static readonly DEFAULT_STAR_SYSTEM_NAME = "SOL";
  static readonly HOURS_TO_MILISEC = 60 * 60 * 1000; // 3600 seconds
  static readonly HELP_MESSAGE_DISMISS_TIMEOUT = 180 * 1000; // 3 Minutes
  static readonly ERROR_MESSAGE_DISMISS_TIMEOUT = 60 * 1000; // 1 Minute
  static readonly DEFAULT_RAVENCOLONIAL_TIMEOUT = 6 * 60 * 60 * 1000; // 6 Hours
  static readonly DEFAULT_EDSM_TRAFFIC_TIMEOUT = 2 * 60 * 60 * 1000; // 2 Hours
  static readonly EDSM_FACTIONS_CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 Hours
  static readonly EDSM_DEATHS_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 Hours
  static readonly EDSM_SERVER_STATUS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 Minutes
  static readonly DEFAULT_SYSTEM_INFO_CACHE_MAX_AGE_HOURS = 24 * 30; // 30 Days
  static readonly DEFAULT_HTTP_TIMEOUT_MS = 10 * 1000; // 10 Seconds
  static readonly RAVENCOLONIAL_HTTP_TIMEOUT_MS = 5 * 1000; // 5 Seconds
  static readonly ENRICHMENT_HTTP_TIMEOUT_MS = 2500; // 2.5 Seconds
  static readonly BGS_TICK_CACHE_TTL_MS = 15 * 60 * 1000; // 15 Minutes
  static readonly EDSERVERTICK_SUGGEST_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 Hours
  static readonly AI_REQUEST_TIMEOUT_MS = 60 * 1000; // 60 Seconds
  static readonly AI_USER_COOLDOWN_MS = 15 * 1000; // 15 Seconds
  static readonly AI_ANSWER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 Minutes
  static readonly AI_MAX_QUEUE_DEPTH = 4;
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
  static readonly DEFAULT_CONSOLE_GAME_VERSION = "Elite Dangerous Horizons 3.8";
  static readonly DEFAULT_TEAM_ACTIVITY = "Any";
  static readonly DEFAULT_TEAM_ACTIVITY_VALUE = "any";
  static readonly DEFAULT_TEAM_LOCATION = "Anywhere";
  static readonly DEFAULT_TEAM_DURATION = 1;
  static readonly DEFAULT_GAME_MODE = "open_play";
  static readonly DEFAULT_GAME_MODE_NAME = "Open Play";
  static readonly INVALID_DURATION_MESSAGE =
    "Total session time (start delay + play time) can't be more than 10 hours. Try a shorter duration or start time.";
  static readonly PC_WING_REQUEST_INTERACTION_TITLE = "PC Team Request";
  static readonly XBOX_WING_REQUEST_INTERACTION_TITLE = "Xbox Team Request";
  static readonly PS_WING_REQUEST_INTERACTION_TITLE = "PlayStation Team Request";
  static readonly BOT_WING_DURATION_FIELD_NAME = "Ends Around";
  static readonly BOT_WING_ADDITIONAL_FIELD_NAME = "Notes";

  // Explicit wing field name constants (single source of truth)
  static readonly WING_FIELD_PLATFORM = "Platform";
  static readonly WING_FIELD_GAME_VERSION = "Game Version";
  static readonly WING_FIELD_ACTIVITY = "Activity";
  static readonly WING_FIELD_SUB_ACTIVITY = "Scenario / Focus";
  static readonly WING_FIELD_DIFFICULTY = "Difficulty";
  static readonly WING_FIELD_COLONIZATION_PROJECT = "Colonization Project";
  static readonly WING_FIELD_SYSTEM_INTEL = "System Intel";
  static readonly WING_FIELD_LAST_TICK = "Last BGS Tick (Sol)";
  static readonly WING_FIELD_LOCATION = "Location";
  static readonly WING_FIELD_SPOTS = "Open Spots";
  static readonly WING_FIELD_GAME_MODE = "Game Mode";
  static readonly WING_FIELD_WHEN = "Starts";
  static readonly WING_FIELD_PLAYERS_JOINED = "Players Joined";

  // Legacy labels kept so buttons on messages posted before restart still work
  static readonly LEGACY_WING_FIELD_SPOTS: readonly string[] = [
    "Number of Space in Wing/Team Available",
  ];
  static readonly LEGACY_WING_FIELD_LOCATION: readonly string[] = [
    "Star System/Location",
  ];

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
  static readonly BOT_SYSTEM_TRAFFIC_COMMAND_NAME = "systemtraffic";
  static readonly BOT_ELITE_SERVER_TICK_INFO = "lastservertick";
  static readonly BOT_SYSTEM_DEATH_COMMAND_NAME = "systemdeath";
  static readonly BOT_HELP_COMMAND_NAME = "winghelp";
  static readonly BOT_MAIN_HELP_COMMAND_NAME = "help";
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
  static readonly INTERACTION_SUB_ACTIVITY_ID = "sub_activity";
  static readonly INTERACTION_DIFFICULTY_ID = "difficulty";
  static readonly INTERACTION_WING_COLONIZATION_PROJECT_ID =
    "colonization_project";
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
  static readonly INTERACTION_SYSTEM_FACTION_DESC =
    "View a system's factions, influence %, states, and history graph";
  static readonly INTERACTION_SYSTEM_NAME_DESC =
    "Star system name (e.g. Sol, Shinrarta Dezhra)";
  static readonly INTERACTION_TICK_SYSTEM_NAME_DESC =
    "Star system to check (optional — defaults to Sol)";
  static readonly INTERACTION_MAIN_HELP_DESC =
    "Show a complete guide to all bot commands and features";
  static readonly INTERACTION_HELP_DESC =
    "Show a detailed guide to creating and managing /wing posts";
  static readonly INTERACTION_PING_DESC = "Check if the bot is online";
  static readonly INTERACTION_ASK_AI_QUESTION_ID = "question";
  static readonly INTERACTION_ASK_AI_QUESTION_DESC =
    "Your Elite Dangerous question for the AI";
  static readonly INTERACTION_SUB_ACTIVITY_DESC =
    "Optional focus or role (e.g. Firestorm Rescue, Core Mining)";
  static readonly INTERACTION_DIFFICULTY_DESC =
    "Optional difficulty level (Easy, Normal, Hard)";
  static readonly INTERACTION_WING_COLONIZATION_PROJECT_DESC =
    "Optional: link a colonization project (auto-fills the system & progress)";
  static readonly INTERACTION_DAY_DESC =
    "How many days back to chart (1–100, default 10)";
  static readonly INTERACTION_ARCHITECT_DESC = "Name of the System Architect";
  static readonly INTERACTION_STARPORT_TYPE_DESC =
    "Type of station or facility being built";
  static readonly INTERACTION_IS_PRIMARY_PORT_DESC =
    "Is this the system's primary starport?";
  static readonly INTERACTION_SRV_SURVEY_LINK_DESC =
    "Optional link to SRV Survey";
  static readonly INTERACTION_PROJECT_NAME_DESC =
    "Project name (spaces are handled automatically)";
  static readonly INTERACTION_PROGRESS_DESC =
    "Current completion progress (0–100%)";
  static readonly INTERACTION_NOTES_DESC =
    "Any extra notes about the project";
  static readonly INTERACTION_COLONIZATION_SRV_SURVEY_LINK_DESC =
    "Optional: link to RavenColonial or any tracking page";
  static readonly INTERACTION_COLONIZATION_TIMELEFT_DESC =
    "Time left (e.g. 3w 2d 5h, or 0 for no deadline). Default: 4 weeks";
  static readonly INTERACTION_COLONIZATION_PROJECT_NAME_DESC =
    "Project name (pick from the list or type a new one)";
  static readonly INTERACTION_COLONIZATION_UPDATE_PROJECT_NAME_DESC =
    "Pick the colonization project to update";
  static readonly INTERACTION_COLONIZATION_ARCHITECT_DESC =
    "System Architect's in-game CMDR name";
  static readonly INTERACTION_COLONIZATION_IS_PRIMARY_PORT_DESC =
    "Is this the system's primary starport?";
  static readonly INTERACTION_COLONIZATION_PROGRESS_DESC =
    "Completion progress (0–100%)";
  static readonly INTERACTION_COLONIZATION_NOTES_DESC =
    "Optional notes (what commodities are needed, carrier parked, etc.)";
  static readonly INTERACTION_COLONIZATION_REFERENCE_SYSTEM_NAME_DESC =
    "Reference system to filter colonization projects";
  static readonly INTERACTION_COLONIZATION_STARPORT_TYPE_DESC =
    "Type of station or facility being built";
  static readonly INTERACTION_COLONIZATION_REFERENCE_SYSTEM_DESC =
    "Optional: sort results by distance from this system (e.g. Sol)";

  // Embed colors
  static readonly DEFAULT_EMBED_COLOR = 0xb3b3b3; // Grey
  static readonly EMBED_PC_COLOR = 0xff0000; // Red
  static readonly EMBED_PS_COLOR = 0x0066ff; // Blue
  static readonly EMBED_XBOX_COLOR = 0x00ff00; // Green
  static readonly EMBED_TICK_COLOR = 0xed7d0c; // Elite HUD Orange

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
    { name: "Xbox", value: this.XBOX_PLATFORM },
    { name: "PlayStation", value: this.PS_PLATFORM },
  ];

  static readonly INTERACTION_GAME_VERSION_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Elite Dangerous Odyssey", value: "odyssey" },
    { name: "Elite Dangerous Horizons 4.0", value: "horizon_four_zero" },
    { name: "Elite Dangerous Horizons 3.8", value: "horizon_three_eight" },
    { name: "Elite Dangerous Beyond", value: "beyond" },
    { name: "Any Version", value: "any" },
  ];

  // Quick-pick autocomplete presets for /wing `when` and `duration`
  static readonly WING_WHEN_PRESETS: Array<InteractionChoices<string>> = [
    { name: "Now (right away)", value: "now" },
    { name: "In 15 minutes", value: "15m" },
    { name: "In 30 minutes", value: "30m" },
    { name: "In 45 minutes", value: "45m" },
    { name: "In 1 hour", value: "1h" },
    { name: "In 1 hour 30 minutes", value: "1h 30m" },
    { name: "In 2 hours", value: "2h" },
    { name: "In 3 hours", value: "3h" },
    { name: "In 4 hours", value: "4h" },
  ];

  static readonly WING_DURATION_PRESETS: Array<InteractionChoices<string>> = [
    { name: "30 minutes", value: "30m" },
    { name: "1 hour (default)", value: "1h" },
    { name: "1 hour 30 minutes", value: "1h 30m" },
    { name: "2 hours", value: "2h" },
    { name: "3 hours", value: "3h" },
    { name: "4 hours", value: "4h" },
    { name: "6 hours", value: "6h" },
    { name: "8 hours", value: "8h" },
  ];

  // Derived from unified ACTIVITY_REGISTRY in utils/activities.ts
  static readonly ODYSSEY_SPECIFIC_ACTIVITY: readonly string[] =
    ACTIVITY_REGISTRY.filter((a) => a.availability === "odyssey").map(
      (a) => a.value,
    );

  static readonly INTERACTION_ACTIVITY_CHOICES: Array<
    InteractionChoices<string>
  > = ACTIVITY_REGISTRY.map(({ name, value }) => ({ name, value }));

  static readonly INTERACTION_DIFFICULTY_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Easy", value: "easy" },
    { name: "Normal", value: "normal" },
    { name: "Hard", value: "hard" },
  ];

  static readonly INTERACTION_GAME_MODE_CHOICES: Array<
    InteractionChoices<string>
  > = [
    { name: "Open Play", value: "open_play" },
    { name: "Fatherhood Private Group", value: "tf_pg" },
    { name: "Anti-Xeno Initiative PG", value: "axin_pg" },
    { name: "Squadron Private Group", value: "squadron_pg" },
    { name: "My Private Group", value: "own_pg" },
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
  static readonly BUTTON_AI_SHARE_PREFIX = "ai_share";
  static readonly BUTTON_AI_SEARCH_WEB_PREFIX = "ai_search_web";
  static readonly BUTTON_AI_DELETE_SHARED_PREFIX = "ai_delete_shared";

  // Button Labels corresponding to CustomIDs.
  static readonly BUTTON_DELETE_LABEL = "Delete";
  static readonly BUTTON_CLOSE_LABEL = "Close";
  static readonly BUTTON_DISMISS_LABEL = "Dismiss";
  static readonly BUTTON_DELETE_ACCEPT_MESSAGE_LABEL = "Dismiss Message";
  static readonly BUTTON_NEXT_COLONIZATION_LIST_LABEL = "Next";
  static readonly BUTTON_PREV_COLONIZATION_LIST_LABEL = "Previous";
  static readonly BUTTON_AI_SHARE_LABEL = "Share in Channel";
  static readonly BUTTON_AI_SEARCH_WEB_LABEL = "Search Web";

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
  static readonly EDSERVERTICK_SITE_URL = "https://edservertick.de";
  static readonly EDSERVERTICK_API_BASE_URL =
    "https://edservertick.de/api/v1";
  static readonly EDCAS_SYSTEM_BASE_URL = "https://edcas.de/system/";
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
  static readonly BOT_ELITE_SERVER_TICK_INFO_TITLE = "Server Tick Tracker";
  static readonly BOT_HELP_REPLY_TITLE = "Looking For Team — Wing Guide";
  static readonly BOT_HELP_REPLY_FOOTER_NOTE =
    "Tip: Expired wing cards close automatically — even after a bot restart. Need other commands? Try /help.";
  static readonly BOT_PING_REPLY = "Bots never sleep! I'm online and ready.";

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
