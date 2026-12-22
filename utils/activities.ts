export type ActivityAvailability = "all" | "live_4_0" | "odyssey";
export type ActivityEnrichment = "colonization" | "system_intel" | "bgs_tick";

export interface SubActivityOption {
  name: string;
  value: string;
}

export interface ActivityDefinition {
  value: string;
  name: string;
  availability: ActivityAvailability;
  /** Default open joinable spots when the user omits `spots`. */
  defaultSpots: number;
  /** Upper cap on open joinable spots, or null for unlimited open/large group ops. */
  maxSpots: number | null;
  supportsDifficulty?: boolean;
  enrichments?: readonly ActivityEnrichment[];
  subActivities?: readonly SubActivityOption[];
}

export const STANDARD_WING_DEFAULT_SPOTS = 3;
export const STANDARD_WING_MAX_SPOTS = 4;
export const OPEN_GROUP_DEFAULT_SPOTS = 40;
export const MULTI_CREW_MAX_SPOTS = 2;

export const ACTIVITY_REGISTRY: readonly ActivityDefinition[] = [
  // ── New & Updated Elite Dangerous Activities (2025–2026) ──────────────────
  {
    value: "operations",
    name: "Operations",
    availability: "odyssey",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    subActivities: [
      { name: "Tactical Takedown", value: "tactical_takedown" },
      { name: "Firestorm Rescue", value: "firestorm_rescue" },
      { name: "Reclamation Point", value: "reclamation_point" },
      { name: "Biohazard Takedown", value: "biohazard_takedown" },
      { name: "Rapid Response", value: "rapid_response" },
      { name: "Terminal Prosecution", value: "terminal_prosecution" },
    ],
  },
  {
    value: "powerplay",
    name: "Powerplay 2.0",
    availability: "live_4_0",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    enrichments: ["bgs_tick"],
    subActivities: [
      { name: "Acquisition", value: "acquisition" },
      { name: "Reinforcement", value: "reinforcement" },
      { name: "Undermining", value: "undermining" },
      { name: "Power Conflict Zone", value: "power_cz" },
      { name: "Stronghold Carrier Defense", value: "stronghold_defense" },
      { name: "PP Hauling / Escort", value: "pp_hauling" },
    ],
  },
  {
    value: "colonization",
    name: "System Colonization",
    availability: "live_4_0",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    enrichments: ["colonization"],
    subActivities: [
      { name: "Commodity Hauling", value: "commodity_hauling" },
      { name: "Escort / Security", value: "escort_security" },
      { name: "Site Scouting", value: "site_scouting" },
    ],
  },
  {
    value: "piracy",
    name: "Piracy",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    enrichments: ["system_intel"],
    subActivities: [
      { name: "NPC Piracy (Stand & Deliver)", value: "npc_piracy" },
      { name: "PvP Piracy", value: "pvp_piracy" },
      { name: "Criminal System Raids", value: "criminal_raids" },
    ],
  },
  {
    value: "exobiology",
    name: "Exobiology",
    availability: "odyssey",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Biological Survey (Nomad / Mk II)", value: "bio_survey" },
      { name: "First Footfall Hunting", value: "first_footfall" },
    ],
  },
  {
    value: "surface_mining",
    name: "Surface Mining",
    availability: "live_4_0",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Rhino Surface Extraction", value: "rhino_extraction" },
      { name: "Wing Escort", value: "wing_escort" },
    ],
  },
  {
    value: "passenger",
    name: "Passenger / Transit",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Mass Transit (Lynx Highliner)", value: "mass_transit" },
      { name: "Evacuation / Rescue Runs", value: "evacuation_runs" },
      { name: "VIP Sightseeing", value: "vip_sightseeing" },
    ],
  },
  {
    value: "bgs",
    name: "BGS Manipulation",
    availability: "all",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    enrichments: ["bgs_tick"],
    subActivities: [
      { name: "Wars / CZ Push", value: "wars_cz" },
      { name: "Elections", value: "elections" },
      { name: "Influence / Expansion Push", value: "influence_push" },
      { name: "Retreat Defense", value: "retreat_defense" },
    ],
  },
  {
    value: "squadron_ops",
    name: "Squadron / Vanguard Ops",
    availability: "live_4_0",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    enrichments: ["bgs_tick"],
    subActivities: [
      { name: "Squadron Carrier Logistics", value: "squadron_carrier_logistics" },
      { name: "Shared Bank Run", value: "shared_bank_run" },
      { name: "Coordinated BGS Push", value: "coordinated_bgs" },
    ],
  },
  {
    value: "multi_crew",
    name: "Multi-Crew",
    availability: "all",
    defaultSpots: MULTI_CREW_MAX_SPOTS,
    maxSpots: MULTI_CREW_MAX_SPOTS,
    subActivities: [
      { name: "Helm + Gunner", value: "helm_gunner" },
      { name: "Helm + SLF", value: "helm_slf" },
      { name: "Full Crew", value: "full_crew" },
    ],
  },
  // ── Bonus Activities ──────────────────────────────────────────────────────
  {
    value: "engineering",
    name: "Engineering / Materials",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Guardian Blueprints", value: "guardian_blueprints" },
      { name: "Raw Materials", value: "raw_materials" },
      { name: "Encoded / Manufactured Farming", value: "encoded_manufactured" },
      { name: "Odyssey Gear", value: "odyssey_gear" },
    ],
  },
  {
    value: "search_and_rescue",
    name: "Search & Rescue",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Escape Pods / Wreckage", value: "escape_pods" },
      { name: "Fuel / Repair Support", value: "fuel_repair" },
      { name: "Station Evacuation", value: "station_evacuation" },
    ],
  },
  {
    value: "carrier_logistics",
    name: "Carrier Logistics",
    availability: "live_4_0",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    subActivities: [
      { name: "Tritium Mining / Fueling", value: "tritium_fueling" },
      { name: "Carrier Loading / Unloading", value: "carrier_loading" },
      { name: "Deep-Space Expedition", value: "carrier_expedition" },
    ],
  },
  // ── Existing Core Activities ──────────────────────────────────────────────
  {
    value: "xeno_hunting",
    name: "Xeno Hunting",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    subActivities: [
      { name: "Scout Hunting", value: "scout_hunting" },
      { name: "Interceptor Wing", value: "interceptor_wing" },
      { name: "Hydra / Medusa Run", value: "hydra_medusa" },
    ],
  },
  {
    value: "ax_conflict_zone",
    name: "AX Conflict Zone",
    availability: "all",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    supportsDifficulty: true,
    subActivities: [
      { name: "Low AX CZ", value: "low_ax_cz" },
      { name: "Medium AX CZ", value: "medium_ax_cz" },
      { name: "High AX CZ", value: "high_ax_cz" },
      { name: "Surface AX CZ", value: "surface_ax_cz" },
    ],
  },
  {
    value: "bounty_hunting",
    name: "Bounty Hunting",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    enrichments: ["system_intel"],
    subActivities: [
      { name: "RES (Low / High / Haz)", value: "res_hunting" },
      { name: "Massacre Stacking", value: "massacre_stacking" },
      { name: "Unconfirmed Bounty Hunting", value: "ucb_hunting" },
    ],
  },
  {
    value: "cz_s",
    name: "Conflict Zone (Space)",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    subActivities: [
      { name: "Low Space CZ", value: "low_space_cz" },
      { name: "Medium Space CZ", value: "medium_space_cz" },
      { name: "High Space CZ", value: "high_space_cz" },
    ],
  },
  {
    value: "cz_g",
    name: "Conflict Zone (Ground)",
    availability: "odyssey",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    subActivities: [
      { name: "Low Ground CZ", value: "low_ground_cz" },
      { name: "Medium Ground CZ", value: "medium_ground_cz" },
      { name: "High Ground CZ", value: "high_ground_cz" },
    ],
  },
  {
    value: "ground_stuffs",
    name: "Ground Stuffs",
    availability: "odyssey",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    supportsDifficulty: true,
    subActivities: [
      { name: "Settlement Raids", value: "settlement_raids" },
      { name: "Stealth Heist", value: "stealth_heist" },
      { name: "Reactivation / Restore", value: "reactivation" },
    ],
  },
  {
    value: "trading",
    name: "Trading",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Wing Trade Missions", value: "wing_trade_missions" },
      { name: "Bulk Hauling", value: "bulk_hauling" },
      { name: "Escort Duty", value: "escort_duty" },
    ],
  },
  {
    value: "mining",
    name: "Mining",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Laser Mining", value: "laser_mining" },
      { name: "Core Mining", value: "core_mining" },
      { name: "Sub-Surface Mining", value: "sub_surface_mining" },
      { name: "Surface Mining (Rhino)", value: "surface_mining_rhino" },
    ],
  },
  {
    value: "cg",
    name: "Community Goal",
    availability: "all",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    subActivities: [
      { name: "Combat CG", value: "combat_cg" },
      { name: "Trade CG", value: "trade_cg" },
      { name: "Exploration / Mining CG", value: "exploration_mining_cg" },
    ],
  },
  {
    value: "pvp",
    name: "PVP",
    availability: "all",
    defaultSpots: OPEN_GROUP_DEFAULT_SPOTS,
    maxSpots: null,
    subActivities: [
      { name: "Wing Fight", value: "wing_fight" },
      { name: "Duel / 1v1", value: "duel" },
      { name: "Organic / Powerplay PvP", value: "organic_pvp" },
    ],
  },
  {
    value: "smuggling",
    name: "Smuggling",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    enrichments: ["system_intel"],
    subActivities: [
      { name: "Black Market Runs", value: "black_market" },
      { name: "Criminal System Contraband", value: "criminal_contraband" },
    ],
  },
  {
    value: "exploration",
    name: "Exploration",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Deep Space", value: "deep_space" },
      { name: "Road to Riches", value: "road_to_riches" },
      { name: "Guardian Sites", value: "guardian_sites" },
    ],
  },
  {
    value: "cqc",
    name: "CQC",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
    subActivities: [
      { name: "Deathmatch", value: "deathmatch" },
      { name: "Team Deathmatch", value: "team_deathmatch" },
      { name: "Capture the Flag", value: "capture_the_flag" },
    ],
  },
  {
    value: "help",
    name: "Help",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
  },
  {
    value: "any",
    name: "Any",
    availability: "all",
    defaultSpots: STANDARD_WING_DEFAULT_SPOTS,
    maxSpots: STANDARD_WING_MAX_SPOTS,
  },
];

const ACTIVITY_BY_VALUE = new Map<string, ActivityDefinition>();
const ACTIVITY_BY_LOWER_NAME = new Map<string, ActivityDefinition>();

for (const activity of ACTIVITY_REGISTRY) {
  ACTIVITY_BY_VALUE.set(activity.value.toLowerCase(), activity);
  ACTIVITY_BY_LOWER_NAME.set(activity.name.toLowerCase(), activity);
}

export function isConsolePlatform(platform: string): boolean {
  const normalized = platform.toLowerCase();
  return normalized === "xbox" || normalized === "ps";
}

/**
 * Returns whether an activity is available on the given platform.
 * Legacy console platforms (Xbox / PS) are frozen on Horizons 3.8, so
 * Live 4.0 and Odyssey activities are unavailable there.
 */
export function isActivityAvailableOnPlatform(
  activity: ActivityDefinition,
  platform: string,
): boolean {
  if (!isConsolePlatform(platform)) {
    return true;
  }
  return activity.availability === "all";
}

/**
 * Finds an activity definition by exact `value` or case-insensitive display `name`.
 */
export function findActivity(
  valueOrName: string | null | undefined,
): ActivityDefinition | undefined {
  if (!valueOrName) return undefined;
  const normalized = valueOrName.trim().toLowerCase();
  if (!normalized) return undefined;
  return (
    ACTIVITY_BY_VALUE.get(normalized) ?? ACTIVITY_BY_LOWER_NAME.get(normalized)
  );
}

/**
 * Searches activities for Discord autocomplete (capped to `limit`, default 25).
 * Prioritizes prefix matches and hides Live 4.0 / Odyssey activities on console.
 */
export function searchActivities(
  query: string,
  platform?: string | null,
  limit: number = 25,
): ActivityDefinition[] {
  const normalizedQuery = query.trim().toLowerCase();
  const candidates = platform
    ? ACTIVITY_REGISTRY.filter((activity) =>
        isActivityAvailableOnPlatform(activity, platform),
      )
    : [...ACTIVITY_REGISTRY];

  if (!normalizedQuery) {
    return candidates.slice(0, limit);
  }

  const prefixMatches: ActivityDefinition[] = [];
  const substringMatches: ActivityDefinition[] = [];

  for (const activity of candidates) {
    const nameLower = activity.name.toLowerCase();
    const valueLower = activity.value.toLowerCase();
    if (
      nameLower.startsWith(normalizedQuery) ||
      valueLower.startsWith(normalizedQuery)
    ) {
      prefixMatches.push(activity);
    } else if (
      nameLower.includes(normalizedQuery) ||
      valueLower.includes(normalizedQuery)
    ) {
      substringMatches.push(activity);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

/**
 * Searches sub-activities / scenarios for the selected activity.
 */
export function searchSubActivities(
  activityValueOrName: string | null | undefined,
  query: string,
  limit: number = 25,
): SubActivityOption[] {
  const activity = findActivity(activityValueOrName);
  const subActivities = activity?.subActivities;
  if (!subActivities || subActivities.length === 0) {
    return [];
  }

  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return subActivities.slice(0, limit);
  }

  const prefixMatches: SubActivityOption[] = [];
  const substringMatches: SubActivityOption[] = [];

  for (const option of subActivities) {
    const nameLower = option.name.toLowerCase();
    const valueLower = option.value.toLowerCase();
    if (
      nameLower.startsWith(normalizedQuery) ||
      valueLower.startsWith(normalizedQuery)
    ) {
      prefixMatches.push(option);
    } else if (
      nameLower.includes(normalizedQuery) ||
      valueLower.includes(normalizedQuery)
    ) {
      substringMatches.push(option);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

/**
 * Resolves the display label for a sub-activity choice, preserving custom text.
 */
export function resolveSubActivityName(
  activity: ActivityDefinition | undefined,
  rawSubActivity: string,
): string {
  const trimmed = rawSubActivity.trim();
  if (!trimmed) return "";
  const normalized = trimmed.toLowerCase();
  const match = activity?.subActivities?.find(
    (sub) =>
      sub.value.toLowerCase() === normalized ||
      sub.name.toLowerCase() === normalized,
  );
  return match?.name ?? trimmed;
}

/**
 * Computes open joinable spots for a wing:
 * - If omitted, uses the activity's defaultSpots (3 for standard wings, 2 for multi-crew, 40 for open/large ops).
 * - If maxSpots is null (open/large group ops), no upper limit is enforced.
 * - Otherwise clamps explicit values into [1, maxSpots].
 */
export function resolveActivitySpots(
  activity: ActivityDefinition | undefined,
  rawSpots: number | null | undefined,
): number {
  const defaultSpots = activity?.defaultSpots ?? STANDARD_WING_DEFAULT_SPOTS;
  const maxSpots =
    activity !== undefined ? activity.maxSpots : STANDARD_WING_MAX_SPOTS;

  if (rawSpots === undefined || rawSpots === null) {
    return defaultSpots;
  }

  const parsed = Math.floor(Number(rawSpots));
  if (!Number.isFinite(parsed) || parsed < 1) {
    return defaultSpots;
  }

  if (maxSpots !== null && parsed > maxSpots) {
    return maxSpots;
  }

  return parsed;
}
