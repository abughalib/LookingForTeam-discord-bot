/**
 * LangSearch web search fallback.
 * Requires LANGSEARCH_API_KEY to be set in environment variables.
 */

import { AppSettings } from "../settings";

const LANGSEARCH_API_URL = "https://api.langsearch.com/v1/web-search";

interface LangSearchResult {
  title: string;
  url: string;
  snippet: string;
  summary?: string;
}

interface LangSearchResponse {
  data: {
    webPages: {
      value: LangSearchResult[];
    };
  };
}

export interface WebSearchResponse {
  status: "ok" | "missing_key" | "empty" | "error";
  snippets: string[];
  errorMessage?: string;
}

/**
 * Searches the web using the LangSearch API and returns structured status.
 */
export async function webSearch(
  query: string,
  count: number = 5,
): Promise<WebSearchResponse> {
  const apiKey = process.env.LANGSEARCH_API_KEY;

  if (!apiKey) {
    console.warn(
      "[WebSearch] LANGSEARCH_API_KEY is not set. Skipping web search fallback.",
    );
    return { status: "missing_key", snippets: [] };
  }

  const trimmedQuery = query.trim();
  const normalizedQuery = /elite\s+dangerous/i.test(trimmedQuery)
    ? trimmedQuery
    : `Elite Dangerous game: ${trimmedQuery}`;

  try {
    console.log(`[WebSearch] Searching web for: "${normalizedQuery}"`);

    const response = await fetch(LANGSEARCH_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(AppSettings.DEFAULT_HTTP_TIMEOUT_MS),
      body: JSON.stringify({
        query: normalizedQuery,
        freshness: "noLimit",
        summary: true,
        count,
      }),
    });

    if (!response.ok) {
      console.error(
        `[WebSearch] API error: ${response.status} ${response.statusText}`,
      );
      return {
        status: "error",
        snippets: [],
        errorMessage: `Web search API returned ${response.status} ${response.statusText}`,
      };
    }

    const data = (await response.json()) as LangSearchResponse;
    const results = data?.data?.webPages?.value ?? [];

    if (results.length === 0) {
      console.log("[WebSearch] No results found.");
      return { status: "empty", snippets: [] };
    }

    const MAX_SNIPPET_CHARS = 2000;
    const snippets = results.map((r) => {
      const text = (r.summary ?? r.snippet ?? "").slice(0, MAX_SNIPPET_CHARS);
      return `[Source: ${r.title}]\n${text}`;
    });

    console.log(`[WebSearch] Found ${snippets.length} web results.`);
    return { status: "ok", snippets };
  } catch (error: any) {
    console.error("[WebSearch] Failed to perform web search:", error);
    return {
      status: "error",
      snippets: [],
      errorMessage: error?.message ?? "Unknown web search error",
    };
  }
}
