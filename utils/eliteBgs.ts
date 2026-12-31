import { TickInfo } from "./models";
import { AppSettings } from "./settings";
import { httpsRequest } from "./httpsRequest";

class BGSInfo {
  async getLastTick(
    timeoutMs: number = AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  ): Promise<TickInfo | null> {
    try {
      const response = await httpsRequest(AppSettings.BOT_ELITE_BGS_TICKS_URL, {
        method: "GET",
        headers: AppSettings.BOT_HEADER,
        timeoutMs,
      });

      if (!response.ok) {
        console.error(
          `EliteBGS tick fetch error: ${response.status} ${response.statusText}`,
        );
        return null;
      }

      const json = await response.json();
      if (!Array.isArray(json) || json.length === 0) {
        return null;
      }
      return json[0] as TickInfo;
    } catch (error) {
      console.error("EliteBGS tick fetch exception:", error);
      return null;
    }
  }
}

export default BGSInfo;
