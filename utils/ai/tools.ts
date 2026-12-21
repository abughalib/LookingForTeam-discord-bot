/**
 * Tool implementations for the AI RAG pipeline.
 */

import { generateEmbedding } from "./embedding";
import { searchDocuments } from "./vectorStore";
import { webSearch as langSearch } from "./webSearch";

export interface ToolResult {
  success: boolean;
  content: string;
}

/**
 * Search the local LanceDB knowledge base (invoked programmatically by `llm.ts`).
 */
export async function searchKnowledgeBase(query: string): Promise<ToolResult> {
  try {
    console.log(`[Tool:KB] Searching for: "${query}"`);
    const queryVector = await generateEmbedding(query);
    const results = await searchDocuments(queryVector, 5);

    if (!results || results.length === 0) {
      return {
        success: true,
        content: "No relevant results found in the local knowledge base.",
      };
    }

    const formatted = results
      .map((r: any, i: number) => `[Result ${i + 1}]\n${r.text}`)
      .join("\n\n---\n\n");

    console.log(`[Tool:KB] Found ${results.length} results.`);
    return { success: true, content: formatted };
  } catch (error: any) {
    console.error("[Tool:KB] Error:", error.message);
    return {
      success: false,
      content: `Knowledge base search failed: ${error.message}`,
    };
  }
}

/**
 * Tool: Search the web via LangSearch for information not in the knowledge base.
 */
export async function searchWeb(query: string): Promise<ToolResult> {
  console.log(`[Tool:Web] Searching web for: "${query}"`);
  const result = await langSearch(query, 5);

  switch (result.status) {
    case "missing_key":
      return {
        success: false,
        content: "Web search is unavailable because LANGSEARCH_API_KEY is not configured.",
      };
    case "error":
      return {
        success: false,
        content: `Web search failed: ${result.errorMessage ?? "unknown error"}`,
      };
    case "empty":
      return {
        success: true,
        content: "No relevant web results were found for that query.",
      };
    case "ok":
      return {
        success: true,
        content: result.snippets.join("\n\n---\n\n"),
      };
  }
}

/**
 * Dispatcher: execute a registered LLM tool by name.
 */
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
