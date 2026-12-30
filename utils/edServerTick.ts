import { httpsRequest } from "./httpsRequest";
import { AppSettings } from "./settings";
import { sharedApiCache } from "./apiCache";

export interface EdServerTickSystem {
  system_address: number;
  name: string;
}

export interface EdServerTickPrediction {
  system_address: number;
  last_tick: string;
  next_tick: string;
  window_minutes: number;
  samples: number;
  slots_per_day: number;
}

export interface EdServerTickEntry {
  system_address: number;
  tick_lower: string;
  tick_upper: string;
  bracket_seconds: number;
  detected_at: string;
}

export interface SystemTickBundle {
  system: EdServerTickSystem;
  prediction: EdServerTickPrediction | null;
  ticks: EdServerTickEntry[];
}

export const DEFAULT_TICK_SYSTEM: EdServerTickSystem = {
  system_address: 10477373803,
  name: "Sol",
};

/**
 * Client for https://edservertick.de (per-system Elite Dangerous BGS tick tracker).
 */
class EdServerTickClient {
  private static async fetchJson<T>(
    url: string,
    label: string,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<T | null> {
    try {
      const response = await httpsRequest(url, {
        method: "GET",
        headers: AppSettings.BOT_HEADER,
        timeoutMs,
      });

      if (!response.ok) {
        console.error(
          `edservertick.de ${label} error: ${response.status} ${response.statusText}`,
        );
        return null;
      }

      return (await response.json()) as T;
    } catch (error) {
      console.error(`edservertick.de ${label} fetch failed:`, error);
      return null;
    }
  }

  /**
   * Searches tracked systems for autocomplete or name -> system_address resolution.
   */
  async searchSystems(
    query: string,
    limit: number = 8,
    timeoutMs: number = AppSettings.ENRICHMENT_HTTP_TIMEOUT_MS,
  ): Promise<EdServerTickSystem[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const safeLimit = Math.min(25, Math.max(1, Math.floor(limit)));
    const cacheKey = `edservertick:suggest:${trimmed.toLowerCase()}:${safeLimit}`;
    const cached = await sharedApiCache.getOrFetch(
      cacheKey,
      AppSettings.EDSERVERTICK_SUGGEST_CACHE_TTL_MS,
      async () => {
        const url = `${AppSettings.EDSERVERTICK_API_BASE_URL}/systems/suggest?q=${encodeURIComponent(trimmed)}&limit=${safeLimit}`;
        const data = await EdServerTickClient.fetchJson<EdServerTickSystem[]>(
          url,
          `suggest (${trimmed})`,
          timeoutMs,
        );
        if (!Array.isArray(data)) {
          return null;
        }
        return data.filter(
          (item) =>
            item &&
            typeof item.system_address === "number" &&
            Number.isFinite(item.system_address) &&
            typeof item.name === "string" &&
            item.name.length > 0,
        );
      },
    );

    return cached ?? [];
  }

  /**
   * Fetches the predicted next tick window for a system address (cached 15m).
   */
  async getTickPrediction(
    systemAddress: number,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<EdServerTickPrediction | null> {
    if (!Number.isFinite(systemAddress)) {
      return null;
    }

    const cacheKey = `edservertick:prediction:${systemAddress}`;
    return sharedApiCache.getOrFetch(
      cacheKey,
      AppSettings.BGS_TICK_CACHE_TTL_MS,
      async () => {
        const url = `${AppSettings.EDSERVERTICK_API_BASE_URL}/systems/${encodeURIComponent(String(systemAddress))}/tick-prediction`;
        const data = await EdServerTickClient.fetchJson<EdServerTickPrediction | null>(
          url,
          `prediction (${systemAddress})`,
          timeoutMs,
        );
        if (!data || typeof data.last_tick !== "string") {
          return null;
        }
        return data;
      },
    );
  }

  /**
   * Fetches historical detected tick brackets for a system address (cached 15m).
   */
  async getTickHistory(
    systemAddress: number,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<EdServerTickEntry[]> {
    if (!Number.isFinite(systemAddress)) {
      return [];
    }

    const cacheKey = `edservertick:ticks:${systemAddress}`;
    const cached = await sharedApiCache.getOrFetch(
      cacheKey,
      AppSettings.BGS_TICK_CACHE_TTL_MS,
      async () => {
        const url = `${AppSettings.EDSERVERTICK_API_BASE_URL}/systems/${encodeURIComponent(String(systemAddress))}/ticks`;
        const data = await EdServerTickClient.fetchJson<EdServerTickEntry[]>(
          url,
          `ticks (${systemAddress})`,
          timeoutMs,
        );
        if (!Array.isArray(data)) {
          return null;
        }
        return data.filter(
          (entry) =>
            entry &&
            typeof entry.tick_lower === "string" &&
            typeof entry.tick_upper === "string",
        );
      },
    );

    return cached ?? [];
  }

  /**
   * Resolves a user-provided system name or numeric system_address (from autocomplete).
   * Defaults to Sol when input is empty.
   */
  async resolveSystem(
    rawInput?: string | null,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<EdServerTickSystem | null> {
    const trimmed = rawInput?.trim() ?? "";
    if (!trimmed) {
      return DEFAULT_TICK_SYSTEM;
    }

    // Values coming straight from autocomplete encode "address:name"
    const encodedMatch = /^(\d+):(.+)$/.exec(trimmed);
    if (encodedMatch) {
      const address = Number(encodedMatch[1]);
      const name = encodedMatch[2].trim();
      if (Number.isSafeInteger(address) && name) {
        return { system_address: address, name };
      }
    }

    // Raw numeric system_address
    if (/^\d+$/.test(trimmed)) {
      const address = Number(trimmed);
      if (Number.isSafeInteger(address)) {
        return {
          system_address: address,
          name:
            address === DEFAULT_TICK_SYSTEM.system_address
              ? DEFAULT_TICK_SYSTEM.name
              : `System ${address}`,
        };
      }
    }

    if (trimmed.toLowerCase() === DEFAULT_TICK_SYSTEM.name.toLowerCase()) {
      return DEFAULT_TICK_SYSTEM;
    }

    const matches = await this.searchSystems(trimmed, 8, timeoutMs);
    if (matches.length === 0) {
      return null;
    }

    const exact = matches.find(
      (item) => item.name.toLowerCase() === trimmed.toLowerCase(),
    );
    return exact ?? matches[0];
  }

  /**
   * Resolves a system and fetches both prediction and tick history in parallel.
   */
  async getSystemTickBundle(
    rawInput?: string | null,
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<SystemTickBundle | null> {
    const system = await this.resolveSystem(rawInput, timeoutMs);
    if (!system) {
      return null;
    }

    const [prediction, ticks] = await Promise.all([
      this.getTickPrediction(system.system_address, timeoutMs),
      this.getTickHistory(system.system_address, timeoutMs),
    ]);

    return { system, prediction, ticks };
  }
}

export default EdServerTickClient;
