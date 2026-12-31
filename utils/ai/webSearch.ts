/**
 * LangSearch web search fallback.
 * Note: LangSearch sunset its standalone Rerank API; we use it solely for web search.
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

export interface WebSearchItem {
  title: string;
  url: string;
  text: string;
}

export interface WebSearchResponse {
  status: "ok" | "missing_key" | "empty" | "error";
  snippets: string[];
  results: WebSearchItem[];
  errorMessage?: string;
}

/**
 * Searches the web using the LangSearch API and returns structured status & links.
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
    return { status: "missing_key", snippets: [], results: [] };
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
        results: [],
        errorMessage: `Web search API returned ${response.status} ${response.statusText}`,
      };
    }

    const data = (await response.json()) as LangSearchResponse;
    const rawResults = data?.data?.webPages?.value ?? [];

    if (rawResults.length === 0) {
      console.log("[WebSearch] No results found.");
      return { status: "empty", snippets: [], results: [] };
    }

    const MAX_SNIPPET_CHARS = 1200;
    const results: WebSearchItem[] = rawResults.map((r) => {
      const url = r.url ?? "";
      let title = r.title?.trim() || "";
      // Make raw-URL titles (common from LangSearch) readable in Discord embeds
      if (!title || /^https?:\/\//i.test(title)) {
        try {
          const parsed = new URL(title || url);
          const cleanPath = parsed.pathname.replace(/\/$/, "");
          title = `${parsed.hostname}${cleanPath}`.slice(0, 60);
        } catch {
          title = title || url || "Web source";
        }
      }
      return {
        title,
        url,
        text: (r.summary ?? r.snippet ?? "").slice(0, MAX_SNIPPET_CHARS).trim(),
      };
    });
    const snippets = results.map((r) => `[Source: ${r.title}]\n${r.text}`);

    console.log(`[WebSearch] Found ${results.length} web results.`);
    return { status: "ok", snippets, results };
  } catch (error: any) {
    console.error("[WebSearch] Failed to perform web search:", error);
    return {
      status: "error",
      snippets: [],
      results: [],
      errorMessage: error?.message ?? "Unknown web search error",
    };
  }
}
