/**
 * Retrieval & live data tools for the `/ask` Multi-Step Hybrid RAG pipeline.
 *
 * - `retrieveMultiStepKnowledgeBase`: runs Hybrid Search (Vector + BM25 → RRF)
 *   for each sub-query, deduplicates with a cross-subquery coverage bonus,
 *   optionally reranks, applies bounded version/priority/recency boost, and
 *   reports which sub-queries were uncovered (for targeted web gap-fill).
 * - `fetchLiveTickData`: Reuses `edservertick.de` client
 * - `fetchLiveSystemData`: Reuses EDSM client
 * - `searchWebStructured`: LangSearch web search fallback with clickable URLs
 */

import fs from "fs";
import path from "path";
import EdServerTickClient from "../edServerTick";
import EDSM from "../edsm";
import { AppSettings } from "../settings";
import { embedQuery } from "./embedding";
import { expandQueryForFts, SourceCitation } from "./queryProcessor";
import {
  applyPriorityRecencyBoost,
  applyScoreGate,
  getReranker,
  getRerankerMinScore,
} from "./reranker";
import {
  getAdjacentChunks,
  hybridSearchDocuments,
  RetrievedChunk,
} from "./vectorStore";
import { webSearch as langSearch, WebSearchItem } from "./webSearch";

export interface ToolResult {
  success: boolean;
  content: string;
}

export interface KbRetrievalResult {
  success: boolean;
  confident: boolean;
  bestScore: number;
  mode: "hybrid" | "vector";
  rerankerName: string;
  contextText: string;
  sources: SourceCitation[];
  chunks: RetrievedChunk[];
  imagePaths: string[];
  subQueriesRun: string[];
  uncoveredSubQueries: string[];
  errorMessage?: string;
}

export interface LiveContextResult {
  success: boolean;
  contextText: string;
  sources: SourceCitation[];
}

export interface WebRetrievalResult {
  status: "ok" | "missing_key" | "empty" | "error";
  contextText: string;
  sources: SourceCitation[];
  items: WebSearchItem[];
  errorMessage?: string;
}

const COVERAGE_STOPWORDS = new Set([
  "elite", "dangerous", "about", "what", "when", "where", "which", "whose",
  "with", "from", "that", "this", "these", "those", "have", "does", "will",
  "into", "your", "their", "there", "they", "them", "some", "more", "most",
  "best", "good", "guide", "overview", "mechanics", "effects", "effect",
  "triggers", "trigger", "changes", "change", "start", "started", "getting",
  "things", "thing", "tell", "like", "explain", "recommended", "beginner",
  "beginners", "basics", "basic", "intro", "introduction", "how", "work",
  "works", "working", "make", "need", "should", "would", "could", "using",
  "affect", "affects",
]);

/**
 * Checks whether the top retrieved chunks actually mention the key topic terms
 * from a sub-query. Catches rank-based RRF false positives (e.g., BGS chunks
 * ranking high for an Anti-Xeno ship build question when no AX docs exist).
 */
export function hasLexicalTopicCoverage(
  subQuery: string,
  topChunks: RetrievedChunk[],
): boolean {
  const terms = Array.from(
    new Set(
      subQuery
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !COVERAGE_STOPWORDS.has(w)),
    ),
  );
  // Very generic query with no distinctive content terms -> trust RRF score
  if (terms.length === 0) return true;

  const haystack = topChunks
    .slice(0, 3)
    .map((c) => `${c.title} ${c.section} ${c.text}`.toLowerCase())
    .join(" ");

  const hits = terms.filter((t) => haystack.includes(t)).length;
  // Require at least 60% of distinctive terms (min 1) to be present
  return hits >= Math.max(1, Math.ceil(terms.length * 0.6));
}
const MAX_KB_CONTEXT_CHUNKS = 6;
const MAX_SINGLE_CHUNK_CHARS = 1600;
const MAX_ATTACHED_IMAGES = 2;

const PROJECT_ROOT =
  path.basename(path.resolve(__dirname, "..", "..")) === "dist"
    ? path.resolve(__dirname, "..", "..", "..")
    : path.resolve(__dirname, "..", "..");
const KB_ASSETS_DIR = path.resolve(PROJECT_ROOT, "data", "kb_assets");

/**
 * Resolves up to `MAX_ATTACHED_IMAGES` existing local image paths referenced by
 * accepted chunks, strictly rejecting any path escaping `data/kb_assets/`.
 */
export function resolveSafeImageAssets(chunks: RetrievedChunk[]): string[] {
  const resolved: string[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    if (!chunk.imagePaths) continue;
    for (const rel of chunk.imagePaths.split(",")) {
      const cleaned = rel.trim().replace(/\\/g, "/");
      if (!cleaned || cleaned.includes("..") || path.isAbsolute(cleaned)) continue;
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);

      const candidate = path.resolve(KB_ASSETS_DIR, cleaned);
      if (
        candidate.startsWith(`${KB_ASSETS_DIR}${path.sep}`) &&
        fs.existsSync(candidate)
      ) {
        resolved.push(candidate);
        if (resolved.length >= MAX_ATTACHED_IMAGES) return resolved;
      }
    }
  }
  return resolved;
}

export function formatChunkCitationLabel(chunk: RetrievedChunk): string {
  const parts: string[] = [chunk.title || chunk.docId];
  if (chunk.version && chunk.version > 1) parts.push(`v${chunk.version}`);
  if (chunk.publishedAt) parts.push(chunk.publishedAt);
  if (chunk.section) parts.push(`§${chunk.section}`);
  if (chunk.pageStart > 0) {
    parts.push(
      chunk.pageEnd > chunk.pageStart
        ? `p.${chunk.pageStart}-${chunk.pageEnd}`
        : `p.${chunk.pageStart}`,
    );
  }
  return parts.join(" · ");
}

/**
 * Multi-step Hybrid RAG retrieval:
 * Searches LanceDB once per sub-query, merges unique chunks (rewarding chunks
 * relevant to multiple sub-queries), optionally cross-encoder reranks, and
 * applies bounded version/priority/recency weighting so newer guides win ties.
 */
export async function retrieveMultiStepKnowledgeBase(
  originalQuery: string,
  subQueries: string[],
  options: { maxChunks?: number; perQueryLimit?: number } = {},
): Promise<KbRetrievalResult> {
  const reranker = getReranker();
  const minScore = getRerankerMinScore(reranker);
  const maxChunks = options.maxChunks ?? MAX_KB_CONTEXT_CHUNKS;
  const perQueryLimit = options.perQueryLimit ?? 12;

  const uniqueQueries = Array.from(
    new Set(subQueries.map((q) => q.trim()).filter(Boolean)),
  ).slice(0, 4);
  if (uniqueQueries.length === 0) {
    uniqueQueries.push(originalQuery.trim());
  }

  try {
    console.log(
      `[Tool:KB] Multi-step search (${uniqueQueries.length} sub-query/ies): ${JSON.stringify(uniqueQueries)}`,
    );

    const perQueryResults = await Promise.all(
      uniqueQueries.map(async (subQ) => {
        const queryVector = await embedQuery(subQ);
        const ftsQuery = expandQueryForFts(subQ);
        const { results, mode } = await hybridSearchDocuments(queryVector, ftsQuery, {
          limit: perQueryLimit,
        });
        return { subQ, results, mode };
      }),
    );

    let mode: "hybrid" | "vector" = "vector";
    const mergedMap = new Map<
      string,
      { chunk: RetrievedChunk; hitCount: number; bestRrf: number; bestDist: number }
    >();
    const uncoveredSubQueries: string[] = [];

    for (const { subQ, results, mode: qMode } of perQueryResults) {
      if (qMode === "hybrid") mode = "hybrid";
      if (results.length === 0) {
        uncoveredSubQueries.push(subQ);
        continue;
      }

      // Check both score strength AND actual lexical topic coverage so rank-only
      // RRF hits from unrelated guides (e.g., BGS chunks for AX ship builds)
      // trigger automatic LangSearch web gap-fill with clickable links.
      const topRrf = results[0]?.rrfScore ?? 0;
      const topDist = results[0]?.distance;
      const weakRrf = typeof results[0]?.rrfScore === "number" && topRrf * 20 < minScore;
      const weakDist =
        typeof results[0]?.rrfScore !== "number" &&
        typeof topDist === "number" &&
        1 - topDist / 2 < minScore;
      const weakTopic = !hasLexicalTopicCoverage(subQ, results);
      if (weakRrf || weakDist || weakTopic) {
        uncoveredSubQueries.push(subQ);
      }

      for (const chunk of results) {
        const existing = mergedMap.get(chunk.id);
        if (!existing) {
          mergedMap.set(chunk.id, {
            chunk,
            hitCount: 1,
            bestRrf: chunk.rrfScore ?? 0,
            bestDist: chunk.distance ?? Number.POSITIVE_INFINITY,
          });
        } else {
          existing.hitCount += 1;
          if ((chunk.rrfScore ?? 0) > existing.bestRrf) {
            existing.bestRrf = chunk.rrfScore ?? 0;
          }
          if ((chunk.distance ?? Number.POSITIVE_INFINITY) < existing.bestDist) {
            existing.bestDist = chunk.distance ?? Number.POSITIVE_INFINITY;
          }
        }
      }
    }

    if (mergedMap.size === 0) {
      return {
        success: true,
        confident: false,
        bestScore: 0,
        mode,
        rerankerName: reranker.name,
        contextText: "",
        sources: [],
        chunks: [],
        imagePaths: [],
        subQueriesRun: uniqueQueries,
        uncoveredSubQueries: uniqueQueries,
      };
    }

    // Rerank & boost each sub-query's pool so every sub-query gets guaranteed
    // round-robin representation (prevents one broad sub-query from starving another).
    const perSubRanked: Array<Array<{ item: RetrievedChunk; score: number }>> = [];

    for (const { results } of perQueryResults) {
      if (results.length === 0) continue;
      const scored = await reranker.rerank(
        originalQuery,
        results.slice(0, Math.min(results.length, 12)),
        Math.min(results.length, 12),
      );
      const boostedSub = applyPriorityRecencyBoost(scored);
      perSubRanked.push(
        boostedSub.map((entry) => {
          const hitCount = mergedMap.get(entry.item.id)?.hitCount ?? 1;
          const coverageMult =
            hitCount > 1 ? Math.min(1.15, 1 + (hitCount - 1) * 0.06) : 1;
          return {
            item: entry.item,
            score: Math.min(1, entry.score * coverageMult),
          };
        }),
      );
    }

    // Round-robin pick across sub-queries first, then fill by highest score
    const picked: Array<{ item: RetrievedChunk; score: number }> = [];
    const pickedIds = new Set<string>();
    const maxRounds = Math.max(0, ...perSubRanked.map((list) => list.length));

    for (let round = 0; round < maxRounds && picked.length < maxChunks; round++) {
      for (const list of perSubRanked) {
        if (picked.length >= maxChunks) break;
        const candidate = list[round];
        if (!candidate || pickedIds.has(candidate.item.id)) continue;
        pickedIds.add(candidate.item.id);
        picked.push(candidate);
      }
    }

    picked.sort((a, b) => b.score - a.score);
    const boosted = picked.map((entry) => ({
      item: entry.item,
      score: entry.score,
      rawScore: entry.score,
      source: reranker.name.startsWith("onnx:") ? ("onnx" as const) : ("rrf" as const),
    }));
    const { accepted, bestScore, confident } = applyScoreGate(boosted, minScore);

    console.log(
      `[Tool:KB] mode=${mode} reranker=${reranker.name} subQ=${uniqueQueries.length} ` +
        `merged=${mergedMap.size} accepted=${accepted.length} uncovered=${uncoveredSubQueries.length} ` +
        `bestScore=${bestScore.toFixed(3)} (min=${minScore})`,
    );

    if (!confident) {
      return {
        success: true,
        confident: false,
        bestScore,
        mode,
        rerankerName: reranker.name,
        contextText: "",
        sources: [],
        chunks: [],
        imagePaths: [],
        subQueriesRun: uniqueQueries,
        uncoveredSubQueries: uniqueQueries,
      };
    }

    const expandedBlocks: string[] = [];
    const seenIds = new Set<string>();
    const sources: SourceCitation[] = [];
    const selectedChunks: RetrievedChunk[] = [];

    for (let i = 0; i < accepted.length; i++) {
      const entry = accepted[i];
      const chunk = entry.item;
      if (seenIds.has(chunk.id)) continue;
      seenIds.add(chunk.id);
      selectedChunks.push(chunk);

      let body = chunk.text;
      if (i === 0 && chunk.text.length < 700) {
        const neighbors = await getAdjacentChunks(chunk.docId, chunk.chunkIndex, 1);
        const merged = neighbors
          .filter((n) => n.id === chunk.id || !seenIds.has(n.id))
          .map((n) => {
            seenIds.add(n.id);
            return n.text;
          })
          .join("\n\n");
        if (merged.length > body.length) {
          body = merged;
        }
      }

      const citationIndex = sources.length + 1;
      const label = formatChunkCitationLabel(chunk);
      sources.push({
        index: citationIndex,
        label,
        kind: "kb",
        score: entry.score,
      });

      expandedBlocks.push(
        `[${citationIndex}] (${label})\n${body.slice(0, MAX_SINGLE_CHUNK_CHARS)}`,
      );
    }

    return {
      success: true,
      confident: true,
      bestScore,
      mode,
      rerankerName: reranker.name,
      contextText: expandedBlocks.join("\n\n---\n\n"),
      sources,
      chunks: selectedChunks,
      imagePaths: resolveSafeImageAssets(selectedChunks),
      subQueriesRun: uniqueQueries,
      uncoveredSubQueries,
    };
  } catch (error: any) {
    console.error("[Tool:KB] Error:", error?.message ?? error);
    return {
      success: false,
      confident: false,
      bestScore: 0,
      mode: "vector",
      rerankerName: reranker.name,
      contextText: "",
      sources: [],
      chunks: [],
      imagePaths: [],
      subQueriesRun: uniqueQueries,
      uncoveredSubQueries: [],
      errorMessage: error?.message ?? "Unknown KB error",
    };
  }
}

/**
 * Single-query Hybrid RAG retrieval (delegates to multi-step implementation).
 */
export async function retrieveKnowledgeBase(
  query: string,
  ftsQueryOverride?: string,
): Promise<KbRetrievalResult> {
  return retrieveMultiStepKnowledgeBase(
    query,
    [ftsQueryOverride && ftsQueryOverride !== query ? query : query],
  );
}

/**
 * Fetches live BGS tick prediction & history from `edservertick.de`.
 */
export async function fetchLiveTickData(
  systemName?: string,
): Promise<LiveContextResult> {
  const client = new EdServerTickClient();
  const bundle = await client.getSystemTickBundle(
    systemName ?? null,
    AppSettings.DEFAULT_HTTP_TIMEOUT_MS,
  );

  if (!bundle) {
    return { success: false, contextText: "", sources: [] };
  }

  const { system, prediction, ticks } = bundle;
  const lines: string[] = [
    `System: ${system.name} (address ${system.system_address})`,
  ];

  if (prediction) {
    lines.push(
      `Last detected tick: ${prediction.last_tick}`,
      `Predicted next tick: ${prediction.next_tick} (window ±${prediction.window_minutes} min, ${prediction.samples} samples)`,
    );
  }
  if (ticks.length > 0) {
    const recent = ticks.slice(0, 3).map((t) => `${t.tick_lower} .. ${t.tick_upper}`);
    lines.push(`Recent detected brackets: ${recent.join(" | ")}`);
  }

  const url = `${AppSettings.EDSERVERTICK_SITE_URL}/?system=${encodeURIComponent(system.name)}`;
  return {
    success: true,
    contextText: `[1] (edservertick.de — ${system.name})\n${lines.join("\n")}`,
    sources: [
      {
        index: 1,
        label: `edservertick.de (${system.name})`,
        url,
        kind: "live",
      },
    ],
  };
}

/**
 * Fetches live faction & state snapshot for a system from EDSM.
 */
export async function fetchLiveSystemData(
  systemName: string,
): Promise<LiveContextResult> {
  const edsm = new EDSM();
  const info = await edsm.getSystemFactionInfo(systemName, 0);
  if (!info) {
    return { success: false, contextText: "", sources: [] };
  }

  const topFactions = info.factions
    .slice()
    .sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))
    .slice(0, 7)
    .map((f) => {
      const inf = ((f.influence ?? 0) * 100).toFixed(1);
      const rawActive = f.activeStates as unknown;
      const active =
        Array.isArray(rawActive) && rawActive.length > 0
          ? rawActive
              .map((s: any) => (typeof s === "string" ? s : s?.state))
              .filter(Boolean)
              .join(", ")
          : typeof rawActive === "string" && rawActive.trim().length > 0
            ? rawActive.trim()
            : f.state || "None";
      return `- ${f.name}: ${inf}% (${f.government ?? "Unknown"}, state: ${active})`;
    });

  const summary = [
    `System: ${info.name}`,
    `Controlling faction: ${info.controllingFaction?.name ?? "Unknown"}`,
    `Top factions:\n${topFactions.join("\n")}`,
  ].join("\n");

  const url =
    info.url || `${AppSettings.BOT_INARA_SYSTEM_SEARCH_URL}${encodeURIComponent(info.name)}`;

  return {
    success: true,
    contextText: `[1] (EDSM — ${info.name})\n${summary}`,
    sources: [
      {
        index: 1,
        label: `EDSM (${info.name})`,
        url,
        kind: "live",
      },
    ],
  };
}

/**
 * Searches the web via LangSearch and returns numbered context blocks + clickable citations.
 */
export async function searchWebStructured(
  query: string,
  count: number = 4,
  startIndex: number = 1,
): Promise<WebRetrievalResult> {
  console.log(`[Tool:Web] Searching web for: "${query}"`);
  const result = await langSearch(query, count);

  if (result.status !== "ok") {
    return {
      status: result.status,
      contextText: "",
      sources: [],
      items: [],
      errorMessage: result.errorMessage,
    };
  }

  const sources: SourceCitation[] = [];
  const blocks: string[] = [];

  for (let i = 0; i < result.results.length; i++) {
    const item = result.results[i];
    const index = startIndex + i;
    sources.push({
      index,
      label: item.title,
      url: item.url || undefined,
      kind: "web",
    });
    blocks.push(`[${index}] (${item.title})\n${item.text}`);
  }

  return {
    status: "ok",
    contextText: blocks.join("\n\n---\n\n"),
    sources,
    items: result.results,
  };
}

/** Backwards-compatible text wrapper for `searchKnowledgeBase`. */
export async function searchKnowledgeBase(query: string): Promise<ToolResult> {
  const res = await retrieveKnowledgeBase(query);
  if (!res.success) {
    return {
      success: false,
      content: `Knowledge base search failed: ${res.errorMessage ?? "unknown error"}`,
    };
  }
  if (!res.confident || !res.contextText) {
    return {
      success: true,
      content: "No relevant results found in the local knowledge base.",
    };
  }
  return { success: true, content: res.contextText };
}

/** Backwards-compatible text wrapper for `searchWeb`. */
export async function searchWeb(query: string): Promise<ToolResult> {
  const res = await searchWebStructured(query, 5);
  switch (res.status) {
    case "missing_key":
      return {
        success: false,
        content: "Web search is unavailable because LANGSEARCH_API_KEY is not configured.",
      };
    case "error":
      return {
        success: false,
        content: `Web search failed: ${res.errorMessage ?? "unknown error"}`,
      };
    case "empty":
      return {
        success: true,
        content: "No relevant web results were found for that query.",
      };
    case "ok":
      return { success: true, content: res.contextText };
  }
}

/** Backwards-compatible dispatcher. */
export async function executeTool(
  name: string,
  args: Record<string, string>,
): Promise<string> {
  switch (name) {
    case "search_web":
      return (await searchWeb(args.query ?? "")).content;
    default:
      return `Unknown tool: ${name}`;
  }
}
