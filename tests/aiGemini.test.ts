import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import {
  callGemini,
  getGeminiCooldownStatus,
  isGeminiAvailable,
  resetGeminiCircuitBreaker,
} from "../utils/ai/gemini";

describe("Gemini primary LLM client & circuit breaker", () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    resetGeminiCircuitBreaker();
    process.env.GEMINI_API_KEY = "test-key";
    global.fetch = originalFetch;
  });

  afterAll(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    global.fetch = originalFetch;
  });

  it("returns missing_key without calling fetch when GEMINI_API_KEY is unset", async () => {
    delete process.env.GEMINI_API_KEY;
    const mockFetch = jest.fn() as unknown as typeof fetch;
    global.fetch = mockFetch;

    expect(isGeminiAvailable()).toBe(false);
    const res = await callGemini({ userPrompt: "hello" });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("missing_key");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("opens circuit breaker on HTTP 429 and skips subsequent calls while cooling down", async () => {
    const mockFetch = jest.fn(async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ "retry-after": "30" }),
      text: async () => "Rate limit exceeded",
    })) as unknown as typeof fetch;
    global.fetch = mockFetch;

    const first = await callGemini({ userPrompt: "what is bgs?" });
    expect(first.ok).toBe(false);
    expect(first.reason).toBe("rate_limited");
    expect(getGeminiCooldownStatus().coolingDown).toBe(true);
    expect(isGeminiAvailable()).toBe(false);

    const second = await callGemini({ userPrompt: "next question" });
    expect(second.ok).toBe(false);
    expect(second.reason).toContain("cooldown:");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("returns parsed text on HTTP 200 using x-goog-api-key header", async () => {
    const mockFetch = jest.fn(async (_url: any, init: any) => {
      expect(String(_url)).not.toContain("test-key");
      expect(init.headers["x-goog-api-key"]).toBe("test-key");
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: async () => ({
          candidates: [
            { content: { parts: [{ text: "Boom increases trade profits [1]." }] } },
          ],
        }),
      };
    }) as unknown as typeof fetch;
    global.fetch = mockFetch;

    const res = await callGemini({
      systemPrompt: "Be concise",
      userPrompt: "What does Boom do?",
    });
    expect(res.ok).toBe(true);
    expect(res.text).toBe("Boom increases trade profits [1].");
  });
});
