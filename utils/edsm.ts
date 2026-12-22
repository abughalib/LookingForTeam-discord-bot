import { AppSettings } from "./settings";
import { SystemFactionInfo } from "./systemInfoModel";
import {
  ServerStatusModel,
  SystemDeath,
  SystemInfo,
  SystemTrafficInfo,
} from "./models";
import { cacheSystemInfo, getSystemInfoFromCacheWithAge } from "./database";
import { httpsRequest } from "./httpsRequest";

/*
  EDSM API Queries here.
*/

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
  ): Promise<SystemFactionInfo | null> {
    const url = `${AppSettings.BOT_SYSTEM_FACTION_FETCH_URL}?systemName=${encodeURIComponent(systemName)}&showHistory=${showHistory}`;
    return EDSM.fetchJson<SystemFactionInfo>(url, `faction (${systemName})`);
  }

  // Elite Dangerous server status
  async eliteServerStatus(): Promise<ServerStatusModel | null> {
    return EDSM.fetchJson<ServerStatusModel>(
      AppSettings.BOT_ELITE_SERVER_FETCH_URL,
      "server status",
    );
  }

  // Elite Dangerous system Traffic info with Breakdown by ships
  async getSystemTrafficInfo(
    systemName: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<SystemTrafficInfo | null> {
    const url = `${AppSettings.BOT_SYSTEM_TRAFFIC_FETCH_URL}?systemName=${encodeURIComponent(systemName)}`;
    const data = await EDSM.fetchJson<SystemTrafficInfo>(
      url,
      `traffic (${systemName})`,
      timeoutMs,
    );
    if (!data || !data.name) return null;
    return data;
  }

  async getSystemDeath(
    systemName: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<SystemDeath | null> {
    const url = `${AppSettings.BOT_SYSTEM_DEATHS_INFO_FETCH_URL}?systemName=${encodeURIComponent(systemName)}`;
    const data = await EDSM.fetchJson<SystemDeath>(
      url,
      `death (${systemName})`,
      timeoutMs,
    );
    if (!data || !data.name) return null;
    return data;
  }

  async getSystemFactionInfo(
    systemName: string,
    showHistory: number = 0,
  ): Promise<SystemFactionInfo | null> {
    const jsonData = await this.fetchSystemFactionInfo(systemName, showHistory);

    if (!jsonData || !jsonData.id) {
      return null;
    }

    return {
      id: jsonData.id,
      id64: jsonData.id64,
      name: jsonData.name,
      url: jsonData.url,
      controllingFaction: jsonData.controllingFaction,
      factions: Array.isArray(jsonData.factions) ? jsonData.factions : [],
    };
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

    if (!systemInfoData || !systemInfoData.name || !systemInfoData.coords) {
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
