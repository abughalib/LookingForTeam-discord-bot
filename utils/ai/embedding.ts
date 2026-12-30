/**
 * Batch embedding utility for Ollama.
 *
 * Adds model-appropriate query vs. document prefixes (e.g., BGE, Nomic)
 * and protects against silently exceeding small-model token limits.
 */

import { AppSettings } from "../settings";

const OLLAMA_BASE_URL = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const EMBED_BASE_URL = (
  process.env.EMBED_BASE_URL ?? OLLAMA_BASE_URL
).replace(/\/+$/, "");
const EMBED_API = (
  process.env.EMBED_API ??
  (EMBED_BASE_URL.endsWith("/v1") ? "openai" : "ollama")
).toLowerCase();
const EMBED_API_KEY = process.env.EMBED_API_KEY ?? "";
const OLLAMA_EMBED_MODEL =
  process.env.OLLAMA_EMBED_MODEL ?? "qllama/bge-small-en-v1.5";
const MAX_EMBED_CHARS = Number(process.env.OLLAMA_EMBED_MAX_CHARS ?? 1850);
const OLLAMA_KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE ?? "10m";

const BGE_QUERY_PREFIX =
  "Represent this sentence for searching relevant passages: ";
const QWEN3_QUERY_PREFIX =
  "Instruct: Given a web search query, retrieve relevant passages that answer the query\nQuery: ";

interface OllamaEmbedResponse {
  embeddings: number[][];
}

interface OpenAiEmbedResponse {
  data: Array<{ index: number; embedding: number[] }>;
}

export function getEmbeddingModelName(): string {
  return OLLAMA_EMBED_MODEL;
}

/**
 * Formats text with model-specific retrieval instructions.
 * Only queries receive instruction prefixes for BGE models.
 */
export function formatTextForEmbedding(
  text: string,
  kind: "query" | "document",
  modelName: string = OLLAMA_EMBED_MODEL,
): string {
  const lower = modelName.toLowerCase();
  let formatted = text.trim();

  if (lower.includes("qwen3-embedding")) {
    if (kind === "query" && !formatted.startsWith(QWEN3_QUERY_PREFIX)) {
      formatted = `${QWEN3_QUERY_PREFIX}${formatted}`;
    }
  } else if (lower.includes("nomic-embed")) {
    const prefix = kind === "query" ? "search_query: " : "search_document: ";
    if (!formatted.startsWith(prefix)) {
      formatted = `${prefix}${formatted}`;
    }
  } else if (kind === "query" && lower.includes("bge-")) {
    if (!formatted.startsWith(BGE_QUERY_PREFIX)) {
      formatted = `${BGE_QUERY_PREFIX}${formatted}`;
    }
  } else if (lower.includes("e5-")) {
    const prefix = kind === "query" ? "query: " : "passage: ";
    if (!formatted.startsWith(prefix)) {
      formatted = `${prefix}${formatted}`;
    }
  }

  if (formatted.length > MAX_EMBED_CHARS) {
    formatted = formatted.slice(0, MAX_EMBED_CHARS);
  }
  return formatted;
}

/**
 * Generates an embedding vector for a search query (with model query prefix).
 */
export async function embedQuery(text: string): Promise<number[]> {
  const prepared = formatTextForEmbedding(text, "query");
  const results = await batchGenerateEmbeddings([prepared]);
  return results[0];
}

/**
 * Generates embedding vectors for documents/chunks (with model doc prefix if required).
 */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const prepared = texts.map((t) => formatTextForEmbedding(t, "document"));
  return batchGenerateEmbeddings(prepared);
}

/**
 * Backwards-compatible single-text embedding helper (treats input as a document).
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const results = await batchGenerateEmbeddings([
    text.length > MAX_EMBED_CHARS ? text.slice(0, MAX_EMBED_CHARS) : text,
  ]);
  return results[0];
}

/**
 * Generates embedding vectors for multiple pre-formatted texts in one Ollama API call.
 */
export async function batchGenerateEmbeddings(
  texts: string[],
): Promise<number[][]> {
  if (texts.length === 0) return [];

  try {
    if (EMBED_API === "openai") {
      const endpoint = EMBED_BASE_URL.endsWith("/v1")
        ? `${EMBED_BASE_URL}/embeddings`
        : `${EMBED_BASE_URL}/v1/embeddings`;
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (EMBED_API_KEY) {
        headers.Authorization = `Bearer ${EMBED_API_KEY}`;
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
          model: OLLAMA_EMBED_MODEL,
          input: texts,
        }),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`OpenAI-compat embed error ${response.status}: ${err}`);
      }

      const data = (await response.json()) as OpenAiEmbedResponse;
      if (!Array.isArray(data.data) || data.data.length !== texts.length) {
        throw new Error(
          `Embedding endpoint returned ${data.data?.length ?? 0} embeddings for ${texts.length} inputs.`,
        );
      }
      return data.data
        .slice()
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding);
    }

    const response = await fetch(`${EMBED_BASE_URL}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model: OLLAMA_EMBED_MODEL,
        input: texts,
        keep_alive: OLLAMA_KEEP_ALIVE,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Ollama embed error ${response.status}: ${err}`);
    }

    const data = (await response.json()) as OllamaEmbedResponse;

    if (!Array.isArray(data.embeddings) || data.embeddings.length === 0) {
      throw new Error("Ollama returned empty embeddings.");
    }

    if (data.embeddings.length !== texts.length) {
      throw new Error(
        `Ollama returned ${data.embeddings.length} embeddings for ${texts.length} inputs.`,
      );
    }

    return data.embeddings;
  } catch (error: any) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      throw new Error("Embedding request timed out.");
    }
    if (error?.cause?.code === "ECONNREFUSED") {
      throw new Error(
        `Embedding server at ${EMBED_BASE_URL} is unreachable. Start Ollama (\`ollama serve\`) or LM Studio.`,
      );
    }
    throw error;
  }
}
