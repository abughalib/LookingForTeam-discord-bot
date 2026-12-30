import { describe, expect, it } from "@jest/globals";
import { formatTextForEmbedding } from "../utils/ai/embedding";
import {
  decomposeQueryDeterministic,
  expandQueryForFts,
  formatSourcesForEmbed,
  normalizeQueryKey,
  routeQuery,
  stripThinkingBlocks,
} from "../utils/ai/queryProcessor";

describe("AI query processor & embedding formatting", () => {
  it("expands Elite Dangerous acronyms for BM25 without duplicating existing terms", () => {
    const expanded = expandQueryForFts("Best inf from cz vs bh?");
    expect(expanded.toLowerCase()).toContain("influence");
    expect(expanded.toLowerCase()).toContain("conflict zone");
    expect(expanded.toLowerCase()).toContain("bounty hunting");

    const alreadyFull = expandQueryForFts("How does influence work in BGS?");
    expect(alreadyFull.toLowerCase()).toContain("background simulation");
    expect(alreadyFull.match(/influence/gi)?.length).toBe(1);
  });

  it("routes live tick, live system, fresh web, out-of-scope, and KB questions deterministically", () => {
    expect(routeQuery("When was the last BGS tick?").intent).toBe("live_tick");
    expect(routeQuery("Next tick time in Sol?")).toMatchObject({
      intent: "live_tick",
      systemName: "Sol",
    });
    expect(routeQuery("Who controls Shinrarta Dezhra right now?")).toMatchObject({
      intent: "live_system",
      systemName: "Shinrarta Dezhra",
    });
    expect(routeQuery("Latest patch notes for Elite Dangerous").intent).toBe(
      "fresh_web",
    );
    expect(routeQuery("Write a python script to sort a list").intent).toBe(
      "out_of_scope",
    );
    expect(routeQuery("Best Python mining build for laser mining?").intent).toBe(
      "kb_rag",
    );
    expect(routeQuery("How do I win a War in BGS?").intent).toBe("kb_rag");
  });

  it("strips Qwen-style thinking blocks cleanly", () => {
    const raw = "<think>Let me double check...</think>\nWars are won with combat bonds [1].";
    expect(stripThinkingBlocks(raw)).toBe("Wars are won with combat bonds [1].");
    expect(stripThinkingBlocks("Plain answer")).toBe("Plain answer");
  });

  it("normalizes cache keys and formats embed citations under 1024 chars", () => {
    expect(normalizeQueryKey("  How does   BGS work??? ")).toBe("how does bgs work");
    const formatted = formatSourcesForEmbed([
      { index: 1, label: "BGS Guide · §War · p.14", kind: "kb" },
      { index: 2, label: "edservertick.de", url: "https://edservertick.de", kind: "live" },
    ]);
    expect(formatted).toContain("[1] BGS Guide · §War · p.14");
    expect(formatted).toContain("[2] [edservertick.de](https://edservertick.de)");
  });

  it("applies model-specific embedding prefixes only where appropriate", () => {
    expect(
      formatTextForEmbedding("what is bgs", "query", "qllama/bge-small-en-v1.5"),
    ).toBe("Represent this sentence for searching relevant passages: what is bgs");
    expect(
      formatTextForEmbedding("bgs chunk", "document", "qllama/bge-small-en-v1.5"),
    ).toBe("bgs chunk");
    expect(
      formatTextForEmbedding("what is bgs", "query", "nomic-embed-text"),
    ).toBe("search_query: what is bgs");
    expect(
      formatTextForEmbedding("bgs chunk", "document", "nomic-embed-text"),
    ).toBe("search_document: bgs chunk");
    expect(
      formatTextForEmbedding("what is boom state", "query", "qwen3-embedding:0.6b"),
    ).toBe(
      "Instruct: Given a web search query, retrieve relevant passages that answer the query\nQuery: what is boom state",
    );
    expect(
      formatTextForEmbedding("boom chunk", "document", "text-embedding-qwen3-embedding-0.6b"),
    ).toBe("boom chunk");
  });

  it("decomposes compound BGS + Boom economy questions into focused sub-queries", () => {
    const subs = decomposeQueryDeterministic(
      "tell me about the BGS and how it affects the economy like BOOM state",
    );
    expect(subs.length).toBeGreaterThanOrEqual(2);
    expect(subs.some((q) => /bgs|background simulation/i.test(q))).toBe(true);
    expect(subs.some((q) => /boom/i.test(q))).toBe(true);

    const simple = decomposeQueryDeterministic("What is fuel scooping?");
    expect(simple).toEqual(["What is fuel scooping"]);
  });
});
