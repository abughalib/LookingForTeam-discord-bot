import { RavenColonialProgress } from "./ravenTypes";
import {
  cacheColonizationProgress,
  getColonizationProgressCache,
} from "./database";
import { AppSettings } from "./settings";
import { httpsRequest } from "./httpsRequest";

export class RavenColonial {
  async checkProgressFromRevColonial(
    buildId: string,
  ): Promise<RavenColonialProgress | null> {
    const trimmedId = buildId.trim();
    if (!trimmedId) return null;

    // Check cache first; never let a cache read error block a live API lookup
    try {
      const cachedData = await getColonizationProgressCache(trimmedId);
      if (cachedData) {
        return cachedData;
      }
    } catch (error) {
      console.error("Error reading RavenColonial cache:", error);
    }

    const url = `${AppSettings.BOT_RAVENCOLONIAL_DETAIL_FETCH_URL}${encodeURIComponent(trimmedId)}`;

    try {
      console.log("Cache miss, fetching RavenColonial API for buildId:", trimmedId);
      const response = await httpsRequest(url, {
        method: "GET",
        headers: AppSettings.BOT_REAL_BROWSER_HEADERS,
        timeoutMs: AppSettings.RAVENCOLONIAL_HTTP_TIMEOUT_MS,
      });

      if (!response.ok) {
        console.error(
          `Error fetching RavenColonial data: ${response.status} ${response.statusText}`,
        );
        return null;
      }

      const data = (await response.json()) as RavenColonialProgress;
      if (
        !data ||
        typeof data.maxNeed !== "number" ||
        typeof data.sumNeed !== "number"
      ) {
        console.warn("Invalid RavenColonial payload for buildId:", trimmedId);
        return null;
      }

      try {
        await cacheColonizationProgress(trimmedId, data);
      } catch (cacheError) {
        console.error("Error caching RavenColonial progress:", cacheError);
      }

      return data;
    } catch (error) {
      console.error("RavenColonial fetch exception:", error);
      return null;
    }
  }
}
