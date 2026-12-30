/**
 * Deterministic query preprocessing, Elite Dangerous acronym expansion,
 * intent routing, thinking-tag cleanup, and citation formatting.
 *
 * Runs locally with 0 ms LLM overhead so small CPU models never waste
 * iterations on tool-calling loops.
 */

export type QueryIntent =
  | "out_of_scope"
  | "live_tick"
  | "live_system"
  | "fresh_web"
  | "kb_rag";

export interface RoutedQuery {
  intent: QueryIntent;
  originalQuery: string;
  normalizedQuery: string;
  /** Expanded query text tailored for BM25/FTS matching. */
  ftsQuery: string;
  /** Extracted star system name for live_tick / live_system intents. */
  systemName?: string;
  reason: string;
}

export interface SourceCitation {
  index: number;
  label: string;
  url?: string;
  kind: "kb" | "live" | "web";
  score?: number;
}

/**
 * Domain glossary used to expand acronyms/jargon for BM25 full-text search
 * without altering the user's natural phrasing sent to dense embeddings/reranking.
 */
const ED_GLOSSARY: ReadonlyArray<[RegExp, string]> = [
  [/\bbgs\b/i, "background simulation"],
  [/\binf\b/i, "influence"],
  [/\brep\b/i, "reputation"],
  [/\bczs?\b/i, "conflict zone"],
  [/\bbh\b/i, "bounty hunting"],
  [/\b(?:cb|cbs)\b/i, "combat bond"],
  [/\bax\b/i, "anti-xeno thargoid"],
  [/\bpp\s*2(?:\.0)?\b/i, "powerplay 2.0"],
  [/\bpp\b/i, "powerplay"],
  [/\bcgs?\b/i, "community goal"],
  [/\bfsd\b/i, "frame shift drive"],
  [/\bfcs?\b/i, "fleet carrier"],
  [/\bsrv\b/i, "surface recon vehicle"],
  [/\b(?:eq|exp)\b/i, "expansion"],
  [/\b(?:pf|pmf)\b/i, "player minor faction"],
  [/\b(?:mf)\b/i, "minor faction"],
  [/\b(?:haz\s*res|hazres)\b/i, "hazardous resource extraction site"],
  [/\bres\b/i, "resource extraction site"],
  [/\b(?:slfs?)\b/i, "ship launched fighter"],
  [/\b(?:pov)\b/i, "point of view"],
  [/\b(?:edsm)\b/i, "elite dangerous star map"],
  [/\b(?:inara)\b/i, "inara"],
];

const OBVIOUS_OFF_TOPIC_PATTERNS: ReadonlyArray<RegExp> = [
  /\b(write|debug|refactor|fix)\s+(a\s+)?(python|javascript|typescript|java|c\+\+|rust|sql|bash|html|css)\b/i,
  /\b(recipe|bake|cook|ingredients?)\s+(for|a)\b/i,
  /\b(homework|essay|poem|resume|cover letter|tax return|divorce|medical diagnosis|stock pick)\b/i,
  /\b(minecraft|fortnite|valorant|elden ring|world of warcraft|league of legends|call of duty|gta\s*[56])\b/i,
];

const LIVE_TICK_PATTERN =
  /\b(when\s+(?:is|was|did|will)|latest|last|next|today'?s|current)\b.{0,30}\b(bgs\s*)?tick\b|\b(bgs\s*)?tick\s+(time|status|today|now|window|prediction)\b/i;

const LIVE_SYSTEM_PATTERN =
  /\b(?:who\s+(?:controls|owns|is\s+in\s+charge\s+of)|current\s+(?:factions?|states?|traffic|influence|controlling\s+faction)|what\s+(?:factions?|states?)\s+(?:are|is)\s+(?:in|active\s+in)|system\s+(?:status|info|traffic|factions?|deaths?)\s+(?:of|for|in))\s+([a-z0-9][a-z0-9 '\-]{1,40}?)(?:\s+(?:right\s+now|today|currently|system))?\s*[?.!]*$/i;

const FRESH_WEB_PATTERN =
  /\b(galnet|latest\s+(?:news|patch|update|cg|community goal|ship|release)|today'?s\s+(?:cg|news)|current\s+(?:cg|community goal)|patch\s+notes?|update\s+202[5-9]|new\s+ship\s+(?:in\s+)?202[5-9]|roadmap|stream\s+announcement)\b/i;

export function normalizeQueryKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
}

const FTS_NOISE_WORDS = new Set([
  "elite", "dangerous", "game", "tell", "about", "what", "when", "where",
  "which", "whose", "from", "that", "this", "these", "those", "have", "does",
  "will", "into", "your", "their", "there", "they", "them", "some", "more",
  "most", "like", "moving", "keep", "stay", "make", "need", "should", "would",
  "could", "state", "states", "system", "effects", "effect", "triggers",
  "trigger", "changes", "change", "overview", "mechanics", "guide", "explain",
]);

/**
 * Expands Elite Dangerous acronyms for BM25 full-text recall and trims
 * corpus-wide boilerplate terms that otherwise drown out specific topics
 * (e.g., "boom" and "investment" getting buried under "elite dangerous state").
 */
export function expandQueryForFts(query: string): string {
  const cleaned = query.trim();
  const additions: string[] = [];
  const lower = cleaned.toLowerCase();

  for (const [pattern, expansion] of ED_GLOSSARY) {
    // Only expand acronyms when distinctive terms benefit (skip expanding bare "bgs"
    // into "background simulation" if the user already has specific mechanic words)
    if (pattern.source === "\\bbgs\\b" && /\b(boom|bust|famine|outbreak|lockdown|investment|war|election|retreat|expansion|blight|drought|pirate|holiday|liberty|unrest)\b/i.test(lower)) {
      continue;
    }
    if (pattern.test(cleaned) && !lower.includes(expansion.toLowerCase())) {
      additions.push(expansion);
    }
  }

  const rawTokens = lower
    .replace(/[^a-z0-9\s.'-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const focusedTokens = rawTokens.filter((w) => !FTS_NOISE_WORDS.has(w));
  const baseTerms = focusedTokens.length > 0 ? focusedTokens.join(" ") : cleaned;

  return additions.length > 0 ? `${baseTerms} ${additions.join(" ")}` : baseTerms;
}

function cleanSystemCandidate(raw: string): string | undefined {
  const cleaned = raw
    .trim()
    .replace(/^(?:the\s+)/i, "")
    .replace(/\s+(?:right\s+now|today|currently|please)$/i, "")
    .replace(/[?.!,;:]+$/, "")
    .trim();

  if (cleaned.length < 2 || cleaned.length > 40) return undefined;
  // Ignore generic words that aren't real star systems
  if (/^(game|elite|galaxy|bubble|system|faction|my|our|their|a|an|this|that)$/i.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

/**
 * Deterministically routes a user question to the best data source.
 */
export function routeQuery(rawQuestion: string): RoutedQuery {
  const originalQuery = rawQuestion.trim();
  const normalizedQuery = normalizeQueryKey(originalQuery);
  const ftsQuery = expandQueryForFts(originalQuery);

  // 1. Live BGS tick question -> reuse edservertick.de client
  if (LIVE_TICK_PATTERN.test(originalQuery)) {
    const inSystemMatch = /\b(?:in|for|at)\s+([a-z0-9][a-z0-9 '\-]{1,35}?)(?:\s+system)?\s*[?.!]*$/i.exec(
      originalQuery,
    );
    const systemName = inSystemMatch
      ? cleanSystemCandidate(inSystemMatch[1])
      : undefined;
    return {
      intent: "live_tick",
      originalQuery,
      normalizedQuery,
      ftsQuery,
      systemName,
      reason: "Matched live BGS tick query",
    };
  }

  // 2. Live system controlling faction / current state / traffic -> reuse EDSM
  const liveSysMatch = LIVE_SYSTEM_PATTERN.exec(originalQuery);
  if (liveSysMatch) {
    const systemName = cleanSystemCandidate(liveSysMatch[1]);
    if (systemName) {
      return {
        intent: "live_system",
        originalQuery,
        normalizedQuery,
        ftsQuery,
        systemName,
        reason: `Matched live system query for "${systemName}"`,
      };
    }
  }

  // 3. Clearly off-topic requests (e.g. "write a python script", "bake a cake")
  // Explicit off-topic patterns override ambiguous ship names like "Python".
  const hasExplicitEdContext =
    /\b(elite\s+dangerous|edsm|inara|edmc|journal|bgs|faction|thargoid|fsd|supercruise|commander|cmdr)\b/i.test(
      originalQuery,
    );
  if (
    !hasExplicitEdContext &&
    OBVIOUS_OFF_TOPIC_PATTERNS.some((re) => re.test(originalQuery))
  ) {
    return {
      intent: "out_of_scope",
      originalQuery,
      normalizedQuery,
      ftsQuery,
      reason: "Matched obvious non-Elite Dangerous topic",
    };
  }

  // 4. Fresh news / patch / active CG -> LangSearch web search
  if (FRESH_WEB_PATTERN.test(originalQuery)) {
    return {
      intent: "fresh_web",
      originalQuery,
      normalizedQuery,
      ftsQuery,
      reason: "Matched time-sensitive news/patch/CG query",
    };
  }

  // 5. Default -> Hybrid RAG over local Elite Dangerous / BGS knowledge base
  return {
    intent: "kb_rag",
    originalQuery,
    normalizedQuery,
    ftsQuery,
    reason: "Default knowledge base Hybrid RAG route",
  };
}

/**
 * Deterministically decomposes multi-part Elite Dangerous questions into 2–4
 * focused sub-queries (zero LLM cost fallback when Gemini isn't available).
 *
 * Example:
 *   "tell me about the BGS and how it affects the economy like BOOM state"
 *   -> [
 *        "tell me about the BGS and how it affects the economy like BOOM state",
 *        "BGS background simulation overview",
 *        "how it affects the economy",
 *        "BOOM state effects triggers"
 *      ]
 */
export function decomposeQueryDeterministic(rawQuestion: string): string[] {
  const cleaned = rawQuestion.trim().replace(/\s+/g, " ");
  if (!cleaned) return [];

  const subQueries: string[] = [];
  const seen = new Set<string>();
  const add = (q: string) => {
    const trimmed = q.trim().replace(/^[,\s]+|[?.!,\s]+$/g, "");
    if (trimmed.length < 4) return;
    const key = normalizeQueryKey(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      subQueries.push(trimmed);
    }
  };

  // Detect compound clauses split by conjunctions/transitions
  const clauseSplit = cleaned
    .split(/\b(?:\s+and\s+(?:how|what|why|when|where|also)\s+|\s+also\s+|\s*;\s*|\s*\?\s+(?=[a-z0-9]))/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 6);

  if (clauseSplit.length > 1) {
    for (const clause of clauseSplit) {
      add(clause);
    }
  }

  // Extract explicit BGS/ED states mentioned as examples ("like boom state", "war vs election")
  const namedStates = [
    "boom",
    "bust",
    "famine",
    "outbreak",
    "lockdown",
    "civil liberty",
    "civil unrest",
    "investment",
    "infrastructure failure",
    "pirate attack",
    "public holiday",
    "blight",
    "drought",
    "natural disaster",
    "terrorist attack",
    "expansion",
    "retreat",
    "war",
    "civil war",
    "election",
  ];
  const lower = cleaned.toLowerCase();
  const matchedStates = namedStates.filter((s) =>
    new RegExp(`\\b${s}\\b`, "i").test(lower),
  );

  // If the question mentions both general BGS and specific states/economy, split crisply
  // without bloating queries with boilerplate terms that drown BM25.
  const mentionsBgs = /\b(bgs|background simulation)\b/i.test(lower);
  const mentionsEconomy = /\b(econom(?:y|ic)|market|commodity|trade|price)\b/i.test(lower);

  if (mentionsBgs && (matchedStates.length > 0 || mentionsEconomy)) {
    add("background simulation BGS overview");
  }
  for (const state of matchedStates.slice(0, 2)) {
    add(`${state} preserve extend get into out of`);
  }
  if (mentionsEconomy && matchedStates.length === 0) {
    add("economy states market trade");
  }

  // Keep original query as fallback/anchor if we didn't split meaningfully
  if (subQueries.length === 0) {
    add(cleaned);
  } else if (subQueries.length === 1 && normalizeQueryKey(subQueries[0]) !== normalizeQueryKey(cleaned)) {
    subQueries.unshift(cleaned);
  }

  return subQueries.slice(0, 4);
}

/**
 * Strips `<think>...</think>` reasoning blocks emitted by models like Qwen3
 * when thinking mode is enabled or leaks through.
 */
export function stripThinkingBlocks(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*<think>[\s\S]*$/i, "")
    .trim();
}

/**
 * Formats citations concisely for a Discord embed field (stays under 1024 chars).
 */
export function formatSourcesForEmbed(sources: SourceCitation[]): string {
  if (sources.length === 0) return "";

  const lines: string[] = [];
  let totalLen = 0;
  for (const s of sources) {
    const line = s.url
      ? `[${s.index}] [${s.label}](${s.url})`
      : `[${s.index}] ${s.label}`;
    if (totalLen + line.length + 1 > 980) break;
    lines.push(line);
    totalLen += line.length + 1;
  }
  return lines.join("\n");
}
