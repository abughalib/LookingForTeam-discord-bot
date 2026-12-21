/**
 * Batch embedding utility for Ollama.
 * Sends multiple texts in a single API call — much faster than one-by-one.
 */

import { AppSettings } from "../settings";

const OLLAMA_BASE_URL = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const OLLAMA_EMBED_MODEL =
  process.env.OLLAMA_EMBED_MODEL ?? "qllama/bge-small-en-v1.5";

interface OllamaEmbedResponse {
  embeddings: number[][];
}

/**
 * Generates an embedding vector for a single text using Ollama.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const results = await batchGenerateEmbeddings([text]);
  return results[0];
}

/**
 * Generates embedding vectors for multiple texts in a single Ollama API call.
 */
export async function batchGenerateEmbeddings(
  texts: string[],
): Promise<number[][]> {
  if (texts.length === 0) return [];

  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
      body: JSON.stringify({
        model: OLLAMA_EMBED_MODEL,
        input: texts,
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
      throw new Error("Ollama embedding request timed out.");
    }
    if (error?.cause?.code === "ECONNREFUSED") {
      throw new Error("Ollama is not running. Start it with: ollama serve");
    }
    throw error;
  }
}
