/**
 * Agentic LLM pipeline using Ollama function calling.
 *
 * Flow:
 * 1. Pre-search the local LanceDB knowledge base programmatically
 * 2. Inject retrieved KB context into the prompt alongside `search_web` tool
 * 3. Execute any requested web searches and feed results back
 * 4. Return the synthesized final answer
 */

import { AppSettings } from "../settings";
import { executeTool, searchKnowledgeBase } from "./tools";

const OLLAMA_BASE_URL = process.env.OLLAMA_HOST ?? "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "lfm2.5";

interface ToolCallFunction {
  name: string;
  arguments: string | Record<string, string>;
}

interface ToolCall {
  function: ToolCallFunction;
}

interface OllamaMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ToolCall[];
}

interface OllamaChatResponse {
  message: OllamaMessage;
  done: boolean;
}

// KB is always pre-searched programmatically and injected into context.
// The model only has `search_web` available to avoid re-search loops.
const TOOLS = [
  {
    type: "function",
    function: {
      name: "search_web",
      description:
        "Search the internet for Elite Dangerous information when the provided " +
        "knowledge base context is insufficient. Use for recent news, live events, " +
        "current BGS tick times, or topics not covered in the local documents.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              'A concise web search query. Always include "Elite Dangerous" context.',
          },
        },
        required: ["query"],
      },
    },
  },
];

const SYSTEM_PROMPT = `
You are an AI assistant embedded in a Discord bot for the game Elite Dangerous.
Your ONLY purpose is to answer questions about Elite Dangerous — including BGS (Background Simulation), factions, ships, engineering, exploration, combat, mining, trade, Thargoids, Guardians, Odyssey, Horizons, and related topics.

Rules:
1. SCOPE: If the question is not about Elite Dangerous or space simulation games, respond ONLY with: "I can only answer questions about Elite Dangerous."
2. TOOLS: A local knowledge base search is already performed for you and injected into the prompt. Analyze the provided knowledge base context first. If it contains the answer, respond immediately without calling any tools.
3. WEB SEARCH: Only call the search_web tool if the provided knowledge base context does not have enough information to answer the question, or if you need live/recent internet data.
4. ACCURACY: Do not invent facts. If neither the context nor web search returns enough information, say so clearly.
5. FORMAT: Keep your answer clear, concise, and structured (under 350 words). Use bullet points for lists. Mention sources when using web data.
`.trim();

async function callOllama(messages: OllamaMessage[]): Promise<OllamaMessage> {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      tools: TOOLS,
      stream: false,
      options: {
        temperature: 0.2,
        num_predict: 3072,
        num_ctx: 32768,
      },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Ollama API error ${response.status}: ${err}`);
  }

  const data = (await response.json()) as OllamaChatResponse;
  return data.message;
}

function parseArgs(
  raw: string | Record<string, string>,
): Record<string, string> {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, string>;
    } catch {
      return { query: raw };
    }
  }
  return raw;
}

/**
 * Ask the LLM a question using pre-retrieved KB context and optional web search.
 */
export async function generateAnswer(question: string): Promise<string> {
  console.log("[LLM] Pre-searching local knowledge base...");
  const kbResult = await searchKnowledgeBase(question);

  const kbContext =
    kbResult.success && !kbResult.content.startsWith("No relevant results")
      ? `\n\n[Retrieved from local Elite Dangerous knowledge base]\n${kbResult.content}`
      : "\n\n[Local knowledge base returned no results for this query.]";

  const messages: OllamaMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    {
      role: "user",
      content:
        question +
        kbContext +
        "\n\nUse the knowledge base context above to answer. " +
        "If the context is insufficient, call the search_web tool for additional information.",
    },
  ];

  const MAX_ITERATIONS = 5;

  try {
    for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
      console.log(`[LLM] Iteration ${iteration} — calling model...`);

      const assistantMessage = await callOllama(messages);
      messages.push(assistantMessage);

      if (
        !assistantMessage.tool_calls ||
        assistantMessage.tool_calls.length === 0
      ) {
        const answer = assistantMessage.content?.trim();
        if (!answer) {
          console.warn("[LLM] Model returned empty content.");
          return "The AI model did not produce a final answer. Please try rephrasing your question.";
        }

        if (answer.length > 3500) {
          return (
            answer.slice(0, 3500) +
            "\n\n*(Answer truncated due to Discord length limits)*"
          );
        }
        return answer;
      }

      for (const toolCall of assistantMessage.tool_calls) {
        const name = toolCall.function.name;
        const args = parseArgs(toolCall.function.arguments);

        console.log(`[LLM] Tool call: ${name}(${JSON.stringify(args)})`);
        const result = await executeTool(name, args);

        messages.push({ role: "tool", content: result });
      }
    }

    return "I was unable to find a satisfactory answer after searching. Please try rephrasing your question.";
  } catch (error: any) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError") {
      console.error("[LLM] Request to Ollama timed out.");
      return "The AI request timed out. Please try again in a moment.";
    }
    if (error?.cause?.code === "ECONNREFUSED") {
      console.error("[LLM] Ollama is not running.");
      return "The AI language model is offline. Please make sure Ollama is running (`ollama serve`).";
    }
    console.error("[LLM] Error:", error?.message ?? error);
    return "Sorry, I encountered an error while processing your request.";
  }
}
