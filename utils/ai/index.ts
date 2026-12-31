/**
 * AI pipeline entry points.
 *
 * Uses deterministic routing + LanceDB Hybrid Search (Vector + BM25 FTS + RRF)
 * + optional local CPU reranking + score-gated LangSearch web fallback.
 */

import { embedDocuments } from "./embedding";
import {
  AskAiOptions,
  AskAiResponse,
  generateAnswer,
  generateAnswerDetailed,
} from "./llm";
import { insertDocuments, KnowledgeChunk } from "./vectorStore";

export { generateAnswer, generateAnswerDetailed };
export type { AskAiOptions, AskAiResponse };

/**
 * Adds a single document chunk to the local LanceDB knowledge base.
 */
export async function addDocumentToKnowledgeBase(
  id: string,
  text: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    console.log(`[KB] Indexing document: ${id}`);
    const docId = String(metadata.docId ?? id.replace(/-chunk-\d+$/, ""));
    const title = String(metadata.title ?? docId);
    const source = String(metadata.source ?? "manual");
    const section = String(metadata.section ?? "");
    const header = `[Document: ${title}${section ? ` | Section: ${section}` : ""}]`;
    const searchText = `${header}\n${text}`;
    const [vector] = await embedDocuments([searchText]);

    const chunk: KnowledgeChunk = {
      id,
      docId,
      title,
      source,
      section,
      tags: Array.isArray(metadata.tags)
        ? metadata.tags.join(",")
        : String(metadata.tags ?? ""),
      patchEra: String(metadata.patchEra ?? "timeless"),
      version: Number(metadata.version ?? 1) || 1,
      publishedAt: String(metadata.publishedAt ?? ""),
      priority: Number(metadata.priority ?? 5) || 5,
      supersedes: Array.isArray(metadata.supersedes)
        ? metadata.supersedes.join(",")
        : String(metadata.supersedes ?? ""),
      imagePaths: Array.isArray(metadata.imagePaths)
        ? metadata.imagePaths.join(",")
        : String(metadata.imagePaths ?? ""),
      pageStart: Number(metadata.pageStart ?? 0),
      pageEnd: Number(metadata.pageEnd ?? 0),
      chunkIndex: Number(metadata.chunkIndex ?? 0),
      contentHash: String(metadata.contentHash ?? ""),
      text,
      searchText,
      vector,
    };
    await insertDocuments([chunk]);
    return true;
  } catch (error) {
    console.error("[KB] Failed to index document:", error);
    return false;
  }
}

/**
 * Backwards-compatible string entry point for Discord `/ask`.
 */
export async function askEliteDangerousAI(question: string): Promise<string> {
  return generateAnswer(question);
}

/**
 * Rich entry point returning answer text, origin badge, citations, and latency.
 */
export async function askEliteDangerousAIDetailed(
  question: string,
  options: AskAiOptions = {},
): Promise<AskAiResponse> {
  return generateAnswerDetailed(question, options);
}
