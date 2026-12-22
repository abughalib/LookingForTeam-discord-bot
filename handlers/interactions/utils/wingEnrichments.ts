import {
  getColonizationDataByProjectName,
  getSystemTrafficFromCache,
} from "../../../utils/database";
import EdServerTickClient, {
  DEFAULT_TICK_SYSTEM,
} from "../../../utils/edServerTick";
import EDSM from "../../../utils/edsm";
import {
  formatTimeFromSeconds,
  normalizeProjectName,
  parseCachedJson,
} from "../../../utils/helpers";
import { SystemTrafficInfo } from "../../../utils/models";
import { AppSettings } from "../../../utils/settings";

export interface CachedTickSummary {
  time: string;
}

let cachedTick: { info: CachedTickSummary; expiresAt: number } | null = null;

export function clearTickCache(): void {
  cachedTick = null;
}

/**
 * Fetches the latest Sol BGS tick from edservertick.de with a 10-minute in-memory cache
 * and a short 2.5s timeout so `/wing` is never stalled by external API lag.
 */
export async function getCachedLastTick(
  nowMs: number = Date.now(),
): Promise<CachedTickSummary | null> {
  if (cachedTick && cachedTick.expiresAt > nowMs) {
    return cachedTick.info;
  }

  try {
    const prediction = await new EdServerTickClient().getTickPrediction(
      DEFAULT_TICK_SYSTEM.system_address,
      AppSettings.ENRICHMENT_HTTP_TIMEOUT_MS,
    );
    if (!prediction?.last_tick) return null;

    const info: CachedTickSummary = { time: prediction.last_tick };
    cachedTick = {
      info,
      expiresAt: nowMs + AppSettings.BGS_TICK_CACHE_TTL_MS,
    };
    return info;
  } catch (error) {
    console.error("Enrichment BGS tick fetch failed:", error);
    return null;
  }
}

/**
 * Builds a concise EDSM traffic/death summary for hotspot awareness.
 * Checks the local traffic cache first and caps external calls at 2.5s.
 */
export async function getSystemIntelSummary(
  systemName: string,
): Promise<string | null> {
  const trimmed = systemName.trim();
  if (!trimmed || trimmed.toLowerCase() === AppSettings.DEFAULT_TEAM_LOCATION.toLowerCase()) {
    return null;
  }

  const edsm = new EDSM();

  const trafficPromise = (async (): Promise<SystemTrafficInfo | null> => {
    try {
      const cached = await getSystemTrafficFromCache(trimmed);
      if (cached) {
        const parsed = parseCachedJson<SystemTrafficInfo>(
          cached.data,
          `systemTraffic:${trimmed}`,
        );
        if (parsed) return parsed;
      }
    } catch {
      // Proceed to live fetch
    }
    return edsm.getSystemTrafficInfo(
      trimmed,
      AppSettings.ENRICHMENT_HTTP_TIMEOUT_MS,
    );
  })();

  const deathPromise = edsm.getSystemDeath(
    trimmed,
    AppSettings.ENRICHMENT_HTTP_TIMEOUT_MS,
  );

  const [trafficResult, deathResult] = await Promise.allSettled([
    trafficPromise,
    deathPromise,
  ]);

  const parts: string[] = [];

  if (
    trafficResult.status === "fulfilled" &&
    trafficResult.value?.traffic
  ) {
    const t = trafficResult.value.traffic;
    parts.push(`Traffic: ${t.day}/d · ${t.week}/wk`);
  }

  if (deathResult.status === "fulfilled" && deathResult.value?.deaths) {
    const d = deathResult.value.deaths;
    parts.push(`Deaths: ${d.day}/d · ${d.week}/wk`);
  }

  return parts.length > 0 ? parts.join(" | ") : null;
}

export interface ColonizationEnrichment {
  systemName: string;
  fieldValue: string;
}

/**
 * Looks up an active colonization project from SQLite for `/wing` linking.
 */
export async function getColonizationProjectSummary(
  rawProjectName: string,
): Promise<ColonizationEnrichment | null> {
  const projectName = normalizeProjectName(rawProjectName);
  if (!projectName) return null;

  try {
    const project = await getColonizationDataByProjectName(projectName);
    if (!project) return null;

    const progress = project.progress ?? 0;
    const timeLeft = formatTimeFromSeconds(project.timeLeft);
    const linkPart = project.srv_survey_link
      ? ` · [Link](${project.srv_survey_link})`
      : "";

    return {
      systemName: project.systemName,
      fieldValue:
        `**${project.projectName}** (${project.starPortType})\n` +
        `Progress: ${progress}% · Time Left: ${timeLeft}${linkPart}`,
    };
  } catch (error) {
    console.error("Enrichment colonization lookup failed:", error);
    return null;
  }
}
