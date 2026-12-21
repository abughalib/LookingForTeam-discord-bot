/**
 * AI pipeline entry points.
 *
 * Local LanceDB context is always pre-searched programmatically before calling
 * the LLM; the model can then invoke `search_web` when additional/live data is needed.
 */

import { generateEmbedding } from "./embedding";
import { generateAnswer } from "./llm";
import { DocumentChunk, insertDocuments } from "./vectorStore";

export { generateAnswer };

/**
 * Adds a document chunk to the local LanceDB knowledge base.
 * Used by the ingestion pipeline (scripts/ingestPdf.ts).
 */
export async function addDocumentToKnowledgeBase(
  id: string,
  text: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  try {
    console.log(`[KB] Indexing document: ${id}`);
    const vector = await generateEmbedding(text);

    const chunk: DocumentChunk = { id, text, vector, metadata };
    await insertDocuments([chunk]);
    return true;
  } catch (error) {
    console.error("[KB] Failed to index document:", error);
    return false;
  }
}

/**
 * Main entry point for Discord's `/ask` command.
 * Delegates to the agentic LLM pipeline in `llm.ts`.
 */
export async function askEliteDangerousAI(question: string): Promise<string> {
  return generateAnswer(question);
}
