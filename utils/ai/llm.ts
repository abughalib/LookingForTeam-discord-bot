/**
 * Multi-Step Hybrid RAG Synthesis Pipeline
 *
 * Provider chain:
 *   1. **Gemini Flash-Lite** (primary free tier when `GEMINI_API_KEY` is set)
 *      — handles fast query decomposition + grounded synthesis
 *   2. **Local Ollama** (`qwen3:1.7b` tuned for 4× Neoverse-N1 + 5–6 GB RAM)
 *      — automatic seamless fallback on rate limit (429), outage, or missing key
 *
 * Multi-step flow for knowledge base questions:
 *   1. Decompose complex multi-part questions into 2–4 focused sub-queries
 *      (Gemini JSON planner when available; deterministic splitter otherwise)
 *   2. Run LanceDB Hybrid Search (Vector + BM25 → RRF) per sub-query in parallel
 *   3. Merge, reward cross-subquery hits, optionally rerank, boost newer/higher-version docs
 *   4. Gap-fill uncovered sub-queries via LangSearch web search (when configured)
 *   5. Synthesize one clean, cited, version-aware answer
 */

import { AppSettings } from "../settings";
import { aiRequestQueue, TtlCache } from "./concurrency";
import { callGemini, getGeminiModelName, isGeminiAvailable } from "./gemini";
import {
  decomposeQueryDeterministic,
  normalizeQueryKey,
  routeQuery,
  SourceCitation,
  stripThinkingBlocks,
} from "./queryProcessor";
import {
  fetchLiveSystemData,
  fetchLiveTickData,
  retrieveMultiStepKnowledgeBase,
  searchWebStructured,
} from "./tools";

function getLocalLlmConfig() {
  const ollamaBase = process.env.OLLAMA_HOST ?? "http://localhost:11434";
  const baseUrl = (process.env.LLM_BASE_URL ?? ollamaBase).replace(/\/+$/, "");
  const api = (
    process.env.LLM_API ?? (baseUrl.endsWith("/v1") ? "openai" : "ollama")
  ).toLowerCase();
  const apiKey = process.env.LLM_API_KEY ?? "";
  const model = process.env.LLM_MODEL ?? process.env.OLLAMA_MODEL ?? "qwen3:1.7b";
  const numCtx = Number(process.env.OLLAMA_NUM_CTX ?? 4096);
  const numPredict = Number(process.env.OLLAMA_NUM_PREDICT ?? 640);
  const numThread = Number(process.env.OLLAMA_NUM_THREAD ?? 4);
  const keepAlive = process.env.OLLAMA_KEEP_ALIVE ?? "10m";
  const think = process.env.OLLAMA_THINK === "true";
  return { baseUrl, api, apiKey, model, numCtx, numPredict, numThread, keepAlive, think };
}

export type AnswerOrigin = "kb" | "live" | "web" | "mixed" | "refusal" | "error";
export type LlmProvider = "gemini" | "ollama" | "none";

export interface AskAiResponse {
  question: string;
  answer: string;
  origin: AnswerOrigin;
  provider: LlmProvider;
  modelName?: string;
  sources: SourceCitation[];
  imagePaths?: string[];
  subQueries?: string[];
  cached: boolean;
  latencyMs: number;
  retrievalMode?: "hybrid" | "vector";
  bestScore?: number;
}

export interface AskAiOptions {
  forceWeb?: boolean;
  skipCache?: boolean;
  onStatus?: (status: string) => Promise<void> | void;
}

interface OllamaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface OllamaChatResponse {
  message?: { content?: string };
  done?: boolean;
}

const answerCache = new TtlCache<AskAiResponse>(
  AppSettings.AI_ANSWER_CACHE_TTL_MS,
  100,
);

const SYSTEM_PROMPT = `
You are an Elite Dangerous assistant in a Discord bot.
Answer ONLY using the provided numbered [Source] context blocks.

Rules:
1. SCOPE: If the question is clearly unrelated to Elite Dangerous or space sims, reply ONLY: "I can only answer questions about Elite Dangerous."
2. GROUNDING: Base every fact strictly on the numbered context blocks below. Never invent numbers, caps, or patch details.
3. VERSION PRIORITY: Sources include version/date tags (e.g., v4 · 2026-06). If two sources disagree, ALWAYS trust the higher-version / newer-dated source.
4. CITATIONS: Cite sources inline like [1] or [2] after key claims.
5. STRUCTURE: For multi-part questions, briefly cover each part cleanly (e.g., overview → mechanics → how to trigger/change).
6. HONESTY: If the context misses a requested detail, say so plainly in one sentence and suggest clicking **Search Web** or checking Inara/EDSM.
7. STYLE: Clear, concise, gamer-friendly Markdown under 320 words.
`.trim();

const DECOMPOSE_SYSTEM_PROMPT = `
You break an Elite Dangerous player's question into 1 to 3 short, standalone search queries for a knowledge base (hybrid vector + BM25).
Return ONLY valid JSON matching: {"queries":["..."]}
Rules:
- Simple single-topic questions -> return 1 query.
- Multi-part questions (e.g., "tell me about BGS and how Boom affects economy") -> split into focused queries covering each part (e.g., overview, effects, how it triggers/changes).
- Keep each query under 12 words and include key Elite Dangerous terms (e.g. BGS, Boom, Conflict Zone, Powerplay).
`.trim();

/**
 * Plans 1–4 focused sub-queries.
 * Uses Gemini Flash-Lite when available; falls back instantly to deterministic
 * splitting so zero extra LLM latency ever hits the 4-core CPU server.
 */
async function planSubQueries(question: string): Promise<string[]> {
  if (isGeminiAvailable()) {
    const res = await callGemini({
      systemPrompt: DECOMPOSE_SYSTEM_PROMPT,
      userPrompt: question,
      temperature: 0,
      maxOutputTokens: 160,
      jsonMode: true,
      timeoutMs: 6000,
    });

    if (res.ok) {
      try {
        const parsed = JSON.parse(res.text) as { queries?: unknown };
        if (Array.isArray(parsed.queries)) {
          const cleaned = parsed.queries
            .filter((q): q is string => typeof q === "string" && q.trim().length >= 4)
            .map((q) => q.trim())
            .slice(0, 4);
          if (cleaned.length > 0) {
            console.log(`[Planner] Gemini split into ${cleaned.length} sub-query(ies).`);
            return cleaned;
          }
        }
      } catch {
        console.warn("[Planner] Gemini returned non-JSON; using deterministic splitter.");
      }
    }
  }

  return decomposeQueryDeterministic(question);
}

async function callLocalLlmSinglePass(messages: OllamaMessage[]): Promise<string> {
  const { baseUrl, api, apiKey, model, numCtx, numPredict, numThread, keepAlive, think } =
    getLocalLlmConfig();

  if (api === "openai") {
    const endpoint = baseUrl.endsWith("/v1")
      ? `${baseUrl}/chat/completions`
      : `${baseUrl}/v1/chat/completions`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    // Generous max_tokens so reasoning models (Qwen3.5, GPT-OSS) finish thinking
    // and still return final answer content.
    const maxTokens = Math.max(
      Number.isFinite(numPredict) ? numPredict : 640,
      Number(process.env.LLM_MAX_TOKENS ?? 1500),
    );

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.15,
        max_tokens: maxTokens,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenAI-compat LLM error ${response.status}: ${err}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return stripThinkingBlocks(data.choices?.[0]?.message?.content ?? "");
  }

  const payload: Record<string, unknown> = {
    model,
    messages,
    stream: false,
    keep_alive: keepAlive,
    options: {
      temperature: 0.15,
      num_predict: Number.isFinite(numPredict) ? numPredict : 640,
      num_ctx: Number.isFinite(numCtx) ? numCtx : 4096,
      num_thread: Number.isFinite(numThread) ? numThread : 4,
    },
  };

  if (!think) {
    payload.think = false;
  }

  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Ollama API error ${response.status}: ${err}`);
  }

  const data = (await response.json()) as OllamaChatResponse;
  return stripThinkingBlocks(data.message?.content ?? "");
}

function clampAnswer(answer: string): string {
  const cleaned = answer.trim();
  if (!cleaned) {
    return "I couldn't generate an answer from the retrieved context. Try rephrasing your question.";
  }
  if (cleaned.length > 3400) {
    return (
      cleaned.slice(0, 3400) +
      "\n\n*(Answer shortened to fit Discord limits)*"
    );
  }
  return cleaned;
}

function buildFallbackWithoutLlm(
  error: any,
  sources: SourceCitation[],
  contextText: string,
): string {
  const isOffline = error?.cause?.code === "ECONNREFUSED";
  const isTimeout = error?.name === "TimeoutError" || error?.name === "AbortError";

  if (sources.length > 0 && contextText) {
    const header = isOffline
      ? "Both Gemini and the local AI model are unavailable right now, so here is the top matching snippet:"
      : isTimeout
        ? "The AI model timed out while summarizing, so here is the top matching snippet:"
        : "I hit an error while summarizing, so here is the top matching snippet:";
    return `${header}\n\n${contextText.slice(0, 1200)}`;
  }

  if (isTimeout) {
    return "The AI request timed out. Please try again in a moment.";
  }
  if (isOffline) {
    return "The AI language model is offline. Please make sure Ollama is running (`ollama serve`) or configure `GEMINI_API_KEY`.";
  }
  return "Sorry, I ran into an error while answering your question.";
}

async function reportStatus(
  cb: AskAiOptions["onStatus"],
  text: string,
): Promise<void> {
  if (!cb) return;
  try {
    await cb(text);
  } catch {
    // Never abort answering just because a Discord status edit failed
  }
}

/**
 * Synthesizes an answer using Gemini Flash-Lite first (free tier, no server CPU load),
 * falling back automatically to the queued local Ollama model.
 */
async function synthesizeWithFallback(
  userPrompt: string,
  sources: SourceCitation[],
  contextText: string,
  onStatus?: AskAiOptions["onStatus"],
): Promise<{ answer: string; provider: LlmProvider; modelName?: string }> {
  // 1. Try Gemini Flash-Lite first (doesn't touch the local CPU queue!)
  if (isGeminiAvailable()) {
    await reportStatus(onStatus, "Writing your answer with Gemini…");
    const gemini = await callGemini({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.15,
      maxOutputTokens: 700,
    });
    if (gemini.ok) {
      return {
        answer: clampAnswer(gemini.text),
        provider: "gemini",
        modelName: gemini.model,
      };
    }
    console.warn(`[LLM] Gemini unavailable (${gemini.reason}), falling back to Ollama.`);
  }

  // 2. Fallback to serialized local Ollama queue
  if (aiRequestQueue.isBusy) {
    await reportStatus(
      onStatus,
      `In queue (${aiRequestQueue.pendingCount + 1} ahead) — writing locally…`,
    );
  }

  return aiRequestQueue.run(async () => {
    const { api, model } = getLocalLlmConfig();
    await reportStatus(
      onStatus,
      api === "openai"
        ? "Writing your answer with local LM Studio…"
        : "Writing your answer locally…",
    );
    try {
      const raw = await callLocalLlmSinglePass([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ]);
      return {
        answer: clampAnswer(raw),
        provider: "ollama",
        modelName: model,
      };
    } catch (error: any) {
      console.error("[LLM] Local LLM fallback error:", error?.message ?? error);
      return {
        answer: buildFallbackWithoutLlm(error, sources, contextText),
        provider: "none",
      };
    }
  });
}

/**
 * Main structured entry point for `/ask`.
 */
export async function generateAnswerDetailed(
  question: string,
  options: AskAiOptions = {},
): Promise<AskAiResponse> {
  const start = Date.now();
  const trimmed = question.trim();
  const cacheKey = `${options.forceWeb ? "web:" : "auto:"}${normalizeQueryKey(trimmed)}`;

  if (!options.skipCache) {
    const cached = answerCache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true, latencyMs: Date.now() - start };
    }
  }

  const routed = routeQuery(trimmed);

  // Fast out-of-scope refusal without touching any LLM or DB
  if (!options.forceWeb && routed.intent === "out_of_scope") {
    return {
      question: trimmed,
      answer: "I can only answer questions about Elite Dangerous.",
      origin: "refusal",
      provider: "none",
      sources: [],
      cached: false,
      latencyMs: Date.now() - start,
    };
  }

  let origin: AnswerOrigin = "kb";
  let contextText = "";
  let sources: SourceCitation[] = [];
  let imagePaths: string[] = [];
  let subQueries: string[] | undefined;
  let retrievalMode: "hybrid" | "vector" | undefined;
  let bestScore: number | undefined;

  if (options.forceWeb) {
    await reportStatus(options.onStatus, "Searching the web for Elite Dangerous info…");
    const web = await searchWebStructured(trimmed, 4);
    if (web.status !== "ok") {
      const msg =
        web.status === "missing_key"
          ? "Web search isn't configured on this bot yet (`LANGSEARCH_API_KEY` is missing)."
          : web.status === "empty"
            ? "I couldn't find any relevant web results for that question."
            : "Web search failed right now. Please try again in a moment.";
      return {
        question: trimmed,
        answer: msg,
        origin: "error",
        provider: "none",
        sources: [],
        cached: false,
        latencyMs: Date.now() - start,
      };
    }
    origin = "web";
    contextText = web.contextText;
    sources = web.sources;
  } else if (routed.intent === "live_tick") {
    await reportStatus(options.onStatus, "Checking live BGS tick data…");
    const live = await fetchLiveTickData(routed.systemName);
    if (live.success) {
      origin = "live";
      contextText = live.contextText;
      sources = live.sources;
    }
  } else if (routed.intent === "live_system" && routed.systemName) {
    await reportStatus(
      options.onStatus,
      `Checking live EDSM data for ${routed.systemName}…`,
    );
    const live = await fetchLiveSystemData(routed.systemName);
    if (live.success) {
      origin = "live";
      contextText = live.contextText;
      sources = live.sources;
    }
  } else if (routed.intent === "fresh_web") {
    await reportStatus(options.onStatus, "Checking the web for the latest info…");
    const web = await searchWebStructured(trimmed, 4);
    if (web.status === "ok") {
      origin = "web";
      contextText = web.contextText;
      sources = web.sources;
    }
  }

  // Multi-step Hybrid RAG path (also catches live routes if external API failed)
  if (!contextText && !options.forceWeb) {
    await reportStatus(options.onStatus, "Breaking down your question…");
    subQueries = await planSubQueries(trimmed);

    const searchStatus =
      subQueries.length > 1
        ? `Searching Elite guides (${subQueries.length} angles)…`
        : "Searching Elite Dangerous guides…";
    await reportStatus(options.onStatus, searchStatus);

    const kb = await retrieveMultiStepKnowledgeBase(trimmed, subQueries);
    retrievalMode = kb.mode;
    bestScore = kb.bestScore;

    if (kb.success && kb.confident && kb.contextText) {
      origin = "kb";
      contextText = kb.contextText;
      sources = kb.sources;
      imagePaths = kb.imagePaths;

      // Partial gap-fill: if one or more sub-queries missed locally (or lacked
      // real topic coverage), top up from LangSearch with clickable web links!
      if (
        kb.uncoveredSubQueries.length > 0 &&
        Boolean(process.env.LANGSEARCH_API_KEY?.trim())
      ) {
        const gapQuery =
          kb.uncoveredSubQueries.length === 1
            ? kb.uncoveredSubQueries[0]
            : kb.uncoveredSubQueries.slice(0, 2).join(" ");
        await reportStatus(options.onStatus, "Filling missing details from the web…");
        const webGap = await searchWebStructured(gapQuery, 3, sources.length + 1);
        if (webGap.status === "ok") {
          origin = "mixed";
          contextText = `${contextText}\n\n---\n\n${webGap.contextText}`;
          sources = [...sources, ...webGap.sources];
        }
      }
    } else {
      await reportStatus(
        options.onStatus,
        "Local guides didn't cover that well — checking the web…",
      );
      const web = await searchWebStructured(trimmed, 4);
      if (web.status === "ok") {
        origin = "web";
        contextText = web.contextText;
        sources = web.sources;
      } else {
        const reason =
          !kb.success && kb.errorMessage?.includes("Ollama is not running")
            ? "The local AI embedding model is offline (`ollama serve`)."
            : web.status === "missing_key"
              ? "I couldn't find a confident match in the local guides, and web search isn't configured (`LANGSEARCH_API_KEY` is missing)."
              : "I couldn't find a confident answer in the local guides or on the web. Try rephrasing your question with a bit more detail.";
        return {
          question: trimmed,
          answer: reason,
          origin: "error",
          provider: "none",
          sources: [],
          subQueries,
          cached: false,
          latencyMs: Date.now() - start,
          retrievalMode,
          bestScore,
        };
      }
    }
  }

  const subQueryNote =
    subQueries && subQueries.length > 1
      ? `Sub-topics to cover: ${subQueries.join(" | ")}\n\n`
      : "";
  const userPrompt =
    `Question: ${trimmed}\n\n` +
    subQueryNote +
    `Context:\n${contextText}\n\n` +
    `Write a clear, grounded answer citing [1], [2], etc.`;

  const { answer, provider, modelName } = await synthesizeWithFallback(
    userPrompt,
    sources,
    contextText,
    options.onStatus,
  );

  const result: AskAiResponse = {
    question: trimmed,
    answer,
    origin,
    provider,
    modelName: modelName ?? getGeminiModelName(),
    sources,
    imagePaths: imagePaths.length > 0 ? imagePaths : undefined,
    subQueries,
    cached: false,
    latencyMs: Date.now() - start,
    retrievalMode,
    bestScore,
  };

  if (result.origin !== "error" && result.origin !== "refusal" && result.provider !== "none") {
    if (result.origin === "kb" || result.origin === "web" || result.origin === "mixed") {
      answerCache.set(cacheKey, result);
    }
  }

  return result;
}

/**
 * Backwards-compatible string-only entry point.
 */
export async function generateAnswer(question: string): Promise<string> {
  const res = await generateAnswerDetailed(question);
  return res.answer;
}
