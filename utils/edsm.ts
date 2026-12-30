import { AppSettings } from "./settings";
import { SystemFactionInfo, Factions, FactionStateEntry } from "./systemInfoModel";
import {
  ServerStatusModel,
  SystemDeath,
  SystemInfo,
  SystemTrafficInfo,
  Traffic,
} from "./models";
import { cacheSystemInfo, getSystemInfoFromCacheWithAge } from "./database";
import { httpsRequest } from "./httpsRequest";
import { sharedApiCache } from "./apiCache";

/*
  EDSM API v1 Queries & safe deserialization/normalization.
  Handles PHP JSON quirks (e.g. empty maps serialized as `[]` instead of `{}`).
*/

function toSafeCount(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function normalizeTrafficCounts(raw: unknown): Traffic | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  return {
    total: toSafeCount(obj.total),
    week: toSafeCount(obj.week),
    day: toSafeCount(obj.day),
  };
}

function normalizeBreakdown(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const normalized: Record<string, number> = {};
  for (const [ship, count] of Object.entries(raw as Record<string, unknown>)) {
    const safeCount = Number(count);
    if (ship && Number.isFinite(safeCount) && safeCount > 0) {
      normalized[ship] = safeCount;
    }
  }
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function normalizeStateArray(raw: unknown): FactionStateEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is FactionStateEntry =>
      Boolean(item && typeof item === "object" && typeof (item as any).state === "string"),
    )
    .map((item) => ({
      state: item.state,
      ...(typeof item.trend === "number" ? { trend: item.trend } : {}),
    }));
}

function normalizeHistoryMap<T>(raw: unknown): Record<string, T> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const keys = Object.keys(raw as Record<string, unknown>);
  return keys.length > 0 ? (raw as Record<string, T>) : null;
}

export function normalizeSystemTraffic(raw: unknown): SystemTrafficInfo | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== "string" || !obj.name.trim()) {
    return null;
  }
  return {
    id: Number(obj.id ?? 0),
    ...(obj.id64 !== undefined ? { id64: Number(obj.id64) } : {}),
    name: obj.name,
    ...(typeof obj.url === "string" ? { url: obj.url } : {}),
    discovery:
      obj.discovery && typeof obj.discovery === "object" && !Array.isArray(obj.discovery)
        ? (obj.discovery as SystemTrafficInfo["discovery"])
        : null,
    traffic: normalizeTrafficCounts(obj.traffic),
    breakdown: normalizeBreakdown(obj.breakdown),
  };
}

export function normalizeSystemDeath(raw: unknown): SystemDeath | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== "string" || !obj.name.trim()) {
    return null;
  }
  return {
    id: Number(obj.id ?? 0),
    ...(obj.id64 !== undefined ? { id64: Number(obj.id64) } : {}),
    name: obj.name,
    ...(typeof obj.url === "string" ? { url: obj.url } : {}),
    discovery:
      obj.discovery && typeof obj.discovery === "object" && !Array.isArray(obj.discovery)
        ? (obj.discovery as SystemDeath["discovery"])
        : null,
    deaths: normalizeTrafficCounts(obj.deaths),
  };
}

function normalizeFaction(raw: any): Factions {
  return {
    id: Number(raw?.id ?? 0),
    name: String(raw?.name ?? "Unknown"),
    allegiance: String(raw?.allegiance ?? "Independent"),
    government: String(raw?.government ?? "Unknown"),
    influence: Number.isFinite(Number(raw?.influence)) ? Number(raw.influence) : 0,
    influenceHistory: normalizeHistoryMap<number>(raw?.influenceHistory),
    state: String(raw?.state ?? "None"),
    stateHistory: normalizeHistoryMap<string>(raw?.stateHistory),
    activeStates: normalizeStateArray(raw?.activeStates),
    activeStatesHistory: normalizeHistoryMap<FactionStateEntry[]>(raw?.activeStatesHistory),
    recoveringStates: normalizeStateArray(raw?.recoveringStates),
    recoveringStatesHistory: normalizeHistoryMap<FactionStateEntry[]>(
      raw?.recoveringStatesHistory,
    ),
    pendingStates: normalizeStateArray(raw?.pendingStates),
    pendingStatesHistory: normalizeHistoryMap<FactionStateEntry[]>(raw?.pendingStatesHistory),
    ...(typeof raw?.happiness === "string" ? { happiness: raw.happiness } : {}),
    isPlayer: Boolean(raw?.isPlayer),
    ...(typeof raw?.lastUpdate === "number" ? { lastUpdate: raw.lastUpdate } : {}),
  };
}

function buildSystemParams(systemName: string, systemId?: number): URLSearchParams {
  const params = new URLSearchParams({ systemName });
  if (systemId !== undefined && Number.isFinite(systemId)) {
    params.set("systemId", String(systemId));
  }
  return params;
}

class EDSM {
  private static async fetchJson<T>(
    url: string,
    label: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<T | null> {
    try {
      const resp = await httpsRequest(url, {
        method: "GET",
        headers: AppSettings.BOT_HEADER,
        timeoutMs,
      });

      if (!resp.ok) {
        const body = await resp.text().catch(() => "<unable to read body>");
        console.error(
          `EDSM ${label} non-ok response:`,
          resp.status,
          resp.statusText,
          body.slice(0, 300),
        );
        return null;
      }

      return (await resp.json()) as T;
    } catch (error) {
      console.error(`EDSM ${label} fetch error:`, error);
      return null;
    }
  }

  async fetchSystemFactionInfo(
    systemName: string,
    showHistory: number = 0,
    systemId?: number,
  ): Promise<SystemFactionInfo | null> {
    const params = buildSystemParams(systemName, systemId);
    params.set("showHistory", String(showHistory));
    const url = `${AppSettings.BOT_SYSTEM_FACTION_FETCH_URL}?${params.toString()}`;
    return EDSM.fetchJson<SystemFactionInfo>(url, `faction (${systemName})`);
  }

  // Elite Dangerous server status (cached 5m in memory)
  async eliteServerStatus(): Promise<ServerStatusModel | null> {
    return sharedApiCache.getOrFetch(
      "edsm:server-status",
      AppSettings.EDSM_SERVER_STATUS_CACHE_TTL_MS,
      () =>
        EDSM.fetchJson<ServerStatusModel>(
          AppSettings.BOT_ELITE_SERVER_FETCH_URL,
          "server status",
        ),
    );
  }

  // Elite Dangerous system Traffic info with Breakdown by ships
  async getSystemTrafficInfo(
    systemName: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
    systemId?: number,
  ): Promise<SystemTrafficInfo | null> {
    const params = buildSystemParams(systemName, systemId);
    const url = `${AppSettings.BOT_SYSTEM_TRAFFIC_FETCH_URL}?${params.toString()}`;
    const raw = await EDSM.fetchJson<unknown>(
      url,
      `traffic (${systemName})`,
      timeoutMs,
    );
    return normalizeSystemTraffic(raw);
  }

  // Elite Dangerous system Death info (cached 2h in memory + stale fallback)
  async getSystemDeath(
    systemName: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
    systemId?: number,
  ): Promise<SystemDeath | null> {
    const cacheKey = `edsm:deaths:${systemName.trim().toLowerCase()}:${systemId ?? ""}`;
    return sharedApiCache.getOrFetch(
      cacheKey,
      AppSettings.EDSM_DEATHS_CACHE_TTL_MS,
      async () => {
        const params = buildSystemParams(systemName, systemId);
        const url = `${AppSettings.BOT_SYSTEM_DEATHS_INFO_FETCH_URL}?${params.toString()}`;
        const raw = await EDSM.fetchJson<unknown>(
          url,
          `death (${systemName})`,
          timeoutMs,
        );
        return normalizeSystemDeath(raw);
      },
    );
  }

  // Elite Dangerous system Factions + optional History (cached 3h in memory + stale fallback)
  async getSystemFactionInfo(
    systemName: string,
    showHistory: number = 0,
    systemId?: number,
  ): Promise<SystemFactionInfo | null> {
    const normalizedName = systemName.trim().toLowerCase();
    const historyKey = `edsm:factions:${normalizedName}:${systemId ?? ""}:1`;
    const baseKey = `edsm:factions:${normalizedName}:${systemId ?? ""}:0`;

    // Reuse cached full history response when caller only needs current factions
    if (showHistory === 0) {
      const cachedHistory = sharedApiCache.get<SystemFactionInfo>(historyKey);
      if (cachedHistory?.fresh) {
        return cachedHistory.value;
      }
    }

    const cacheKey = showHistory ? historyKey : baseKey;
    return sharedApiCache.getOrFetch(
      cacheKey,
      AppSettings.EDSM_FACTIONS_CACHE_TTL_MS,
      async () => {
        const raw = await this.fetchSystemFactionInfo(
          systemName,
          showHistory,
          systemId,
        );

        if (!raw || typeof raw !== "object" || Array.isArray(raw) || !raw.id) {
          return null;
        }

        return {
          id: raw.id,
          ...(raw.id64 !== undefined ? { id64: raw.id64 } : {}),
          name: raw.name,
          ...(typeof raw.url === "string" ? { url: raw.url } : {}),
          controllingFaction:
            raw.controllingFaction && typeof raw.controllingFaction === "object"
              ? raw.controllingFaction
              : null,
          factions: Array.isArray(raw.factions)
            ? raw.factions.map(normalizeFaction)
            : [],
        };
      },
    );
  }

  static async getSystemInfo(systemName: string): Promise<SystemInfo | null> {
    let staleCached: SystemInfo | null = null;

    // First, try to get a fresh entry from cache
    try {
      const { systemInfo, isExpired } = await getSystemInfoFromCacheWithAge(
        systemName,
        AppSettings.DEFAULT_SYSTEM_INFO_CACHE_MAX_AGE_HOURS,
      );
      if (systemInfo && !isExpired) {
        return systemInfo;
      }
      if (systemInfo && isExpired) {
        staleCached = systemInfo;
      }
    } catch (error) {
      console.error(
        "Error retrieving system info from cache, proceeding with API call:",
        error,
      );
    }

    // If not in cache or expired, fetch from API
    const url = `${AppSettings.BOT_SYSTEM_INFO_FETCH_URL}?systemName=${encodeURIComponent(systemName)}&showCoordinates=1`;
    const systemInfoData = await EDSM.fetchJson<SystemInfo>(
      url,
      `system info (${systemName})`,
    );

    if (
      !systemInfoData ||
      Array.isArray(systemInfoData) ||
      !systemInfoData.name ||
      !systemInfoData.coords
    ) {
      // Fall back to stale cached coordinates if EDSM failed or timed out
      return staleCached;
    }

    try {
      await cacheSystemInfo(systemInfoData);
    } catch (error) {
      console.error("Error caching system info:", error);
    }

    return systemInfoData;
  }
}

export default EDSM;
