/**
 * Offline MacBook / Workstation enrichment helpers (runs ONLY during ingest).
 *
 * Supports both:
 * - Ollama (`/api/chat`, default)
 * - OpenAI-compatible servers like LM Studio (`/v1/chat/completions`), e.g.:
 *     INGEST_LLM_BASE_URL="http://127.0.0.1:1234/v1"
 *     INGEST_LLM_MODEL="openai/gpt-oss-20b"
 *
 * Costs 0 MB RAM and 0 ms CPU latency on the production Discord server because
 * generated context blurbs and hypothetical gamer questions are baked straight
 * into `searchText` before uploading `data/lancedb/`.
 */

import { AppSettings } from "../settings";

const OLLAMA_BASE_URL = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const INGEST_LLM_BASE_URL = (
  process.env.INGEST_LLM_BASE_URL ?? OLLAMA_BASE_URL
).replace(/\/+$/, "");
const INGEST_LLM_API = (
  process.env.INGEST_LLM_API ??
  (INGEST_LLM_BASE_URL.endsWith("/v1") ? "openai" : "ollama")
).toLowerCase();
const INGEST_LLM_MODEL =
  process.env.INGEST_LLM_MODEL ??
  process.env.OLLAMA_INGEST_MODEL ??
  process.env.OLLAMA_MODEL ??
  "qwen3:8b";
const INGEST_LLM_API_KEY = process.env.INGEST_LLM_API_KEY ?? "";
const ENRICH_TIMEOUT_MS = Number(
  process.env.OLLAMA_INGEST_TIMEOUT_MS ?? AppSettings.AI_REQUEST_TIMEOUT_MS,
);

function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

async function callIngestLlm(prompt: string, maxTokens: number): Promise<string> {
  if (INGEST_LLM_API === "openai") {
    const endpoint = INGEST_LLM_BASE_URL.endsWith("/v1")
      ? `${INGEST_LLM_BASE_URL}/chat/completions`
      : `${INGEST_LLM_BASE_URL}/v1/chat/completions`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (INGEST_LLM_API_KEY) {
      headers.Authorization = `Bearer ${INGEST_LLM_API_KEY}`;
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS),
      body: JSON.stringify({
        model: INGEST_LLM_MODEL,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI-compat ingest enrich error ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return stripThinking(data.choices?.[0]?.message?.content ?? "");
  }

  const response = await fetch(`${INGEST_LLM_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(ENRICH_TIMEOUT_MS),
    body: JSON.stringify({
      model: INGEST_LLM_MODEL,
      stream: false,
      think: false,
      messages: [{ role: "user", content: prompt }],
      options: {
        temperature: 0.2,
        num_predict: maxTokens,
        num_ctx: 4096,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama ingest enrich error ${response.status}`);
  }

  const data = (await response.json()) as { message?: { content?: string } };
  return stripThinking(data.message?.content ?? "");
}

/**
 * Generates a concise 1–2 sentence Anthropic-style contextual prefix situating
 * `chunkText` inside its parent document and section.
 */
export async function generateChunkContext(params: {
  title: string;
  section?: string;
  chunkText: string;
}): Promise<string> {
  const { title, section, chunkText } = params;
  const prompt = [
    `Document: "${title}"${section ? ` | Section: "${section}"` : ""}`,
    `Excerpt:\n"""\n${chunkText.slice(0, 1400)}\n"""`,
    "",
    "Write 1–2 short, factual sentences situating what this excerpt explains within Elite Dangerous (naming the specific mechanic, state, ship, or rule if implied). Do NOT add bullet points, quotes, or filler.",
  ].join("\n");

  try {
    const out = await callIngestLlm(prompt, 700);
    return out.replace(/\s+/g, " ").slice(0, 320);
  } catch (error: any) {
    console.warn(`[Enrich] Context blurb skipped: ${error?.message ?? error}`);
    return "";
  }
}

/**
 * Generates 2–3 casual player questions that `chunkText` directly answers
 * (offline reverse-HyDE / HyPE) so Discord phrasing matches formal guide text.
 */
export async function generateHypotheticalQuestions(params: {
  title: string;
  section?: string;
  chunkText: string;
}): Promise<string[]> {
  const { title, section, chunkText } = params;
  const prompt = [
    `Document: "${title}"${section ? ` | Section: "${section}"` : ""}`,
    `Excerpt:\n"""\n${chunkText.slice(0, 1400)}\n"""`,
    "",
    "Write 3 short, casual questions a gamer might ask in Discord that this excerpt directly answers. Output ONLY the questions, one per line, with no numbering or extra text.",
  ].join("\n");

  try {
    const out = await callIngestLlm(prompt, 700);
    return out
      .split("\n")
      .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
      .filter((line) => line.length >= 10 && line.length <= 160)
      .slice(0, 3);
  } catch (error: any) {
    console.warn(
      `[Enrich] Hypothetical questions skipped: ${error?.message ?? error}`,
    );
    return [];
  }
}
