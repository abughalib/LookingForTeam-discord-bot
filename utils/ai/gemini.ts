/**
 * Zero-dependency Gemini Flash-Lite REST client (primary LLM with free tier).
 *
 * Uses `x-goog-api-key` header (never embeds secrets in URLs/logs) and an
 * automatic circuit breaker cooldown so rate limits (`429`) or transient errors
 * (`503`/timeouts) immediately fall back to local Ollama without stalling users.
 */

const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";

const DEFAULT_GEMINI_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_GEMINI_TIMEOUT_MS = 12_000;
const RATE_LIMIT_COOLDOWN_MS = 60_000;
const TRANSIENT_COOLDOWN_MS = 20_000;

let cooldownUntilMs = 0;
let lastCooldownReason = "";

export interface GeminiCallOptions {
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface GeminiCallResult {
  ok: boolean;
  text: string;
  model: string;
  status?: number;
  reason?: string;
}

export function getGeminiModelName(): string {
  return (process.env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function isGeminiAvailable(now: number = Date.now()): boolean {
  if (!isGeminiConfigured()) return false;
  return now >= cooldownUntilMs;
}

export function getGeminiCooldownStatus(): {
  coolingDown: boolean;
  remainingMs: number;
  reason: string;
} {
  const remainingMs = Math.max(0, cooldownUntilMs - Date.now());
  return {
    coolingDown: remainingMs > 0,
    remainingMs,
    reason: lastCooldownReason,
  };
}

export function resetGeminiCircuitBreaker(): void {
  cooldownUntilMs = 0;
  lastCooldownReason = "";
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 5 * 60_000);
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    const diff = dateMs - Date.now();
    if (diff > 0) return Math.min(diff, 5 * 60_000);
  }
  return null;
}

function openCooldown(ms: number, reason: string): void {
  cooldownUntilMs = Date.now() + ms;
  lastCooldownReason = reason;
  console.warn(
    `[Gemini] Circuit breaker open for ${Math.ceil(ms / 1000)}s (${reason}). Falling back to Ollama.`,
  );
}

/**
 * Invokes Gemini `generateContent` via REST fetch.
 * Never throws — returns `{ ok: false, reason }` so callers fall back cleanly.
 */
export async function callGemini(
  options: GeminiCallOptions,
): Promise<GeminiCallResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = getGeminiModelName();

  if (!apiKey) {
    return { ok: false, text: "", model, reason: "missing_key" };
  }
  if (!isGeminiAvailable()) {
    return {
      ok: false,
      text: "",
      model,
      reason: `cooldown:${lastCooldownReason}`,
    };
  }

  const timeoutMs =
    options.timeoutMs ??
    (Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_GEMINI_TIMEOUT_MS);

  const generationConfig: Record<string, unknown> = {
    temperature: options.temperature ?? 0.15,
    maxOutputTokens: options.maxOutputTokens ?? 640,
  };
  if (options.jsonMode) {
    generationConfig.responseMimeType = "application/json";
  }

  const body: Record<string, unknown> = {
    contents: [
      {
        role: "user",
        parts: [{ text: options.userPrompt }],
      },
    ],
    generationConfig,
  };

  if (options.systemPrompt) {
    body.systemInstruction = {
      parts: [{ text: options.systemPrompt }],
    };
  }

  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify(body),
    });

    if (response.status === 429) {
      const retryMs =
        parseRetryAfterMs(response.headers.get("retry-after")) ??
        RATE_LIMIT_COOLDOWN_MS;
      openCooldown(retryMs, "HTTP 429 rate limit");
      return { ok: false, text: "", model, status: 429, reason: "rate_limited" };
    }

    if (response.status >= 500 || response.status === 408) {
      openCooldown(TRANSIENT_COOLDOWN_MS, `HTTP ${response.status}`);
      return {
        ok: false,
        text: "",
        model,
        status: response.status,
        reason: `http_${response.status}`,
      };
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      console.warn(
        `[Gemini] Non-ok response ${response.status}: ${errBody.slice(0, 200)}`,
      );
      if (response.status === 401 || response.status === 403) {
        openCooldown(5 * 60_000, `HTTP ${response.status} auth`);
      }
      return {
        ok: false,
        text: "",
        model,
        status: response.status,
        reason: `http_${response.status}`,
      };
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!text) {
      return { ok: false, text: "", model, reason: "empty_response" };
    }

    return { ok: true, text, model, status: response.status };
  } catch (error: any) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    openCooldown(
      TRANSIENT_COOLDOWN_MS,
      isTimeout ? "timeout" : error?.message ?? "network error",
    );
    return {
      ok: false,
      text: "",
      model,
      reason: isTimeout ? "timeout" : error?.message ?? "network_error",
    };
  }
}
