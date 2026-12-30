import { describe, expect, it } from "@jest/globals";
import {
  applyPriorityRecencyBoost,
  applyScoreGate,
  computePriorityRecencyMultiplier,
  NoopReranker,
  sigmoid,
} from "../utils/ai/reranker";

describe("AI reranker & score gating", () => {
  it("normalizes logits with sigmoid safely", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5);
    expect(sigmoid(100)).toBe(1);
    expect(sigmoid(-100)).toBe(0);
    expect(sigmoid(Number.NaN)).toBe(0);
  });

  it("scores RRF candidates and enforces topK in NoopReranker", async () => {
    const reranker = new NoopReranker();
    const candidates = [
      { id: "a", text: "first", rrfScore: 0.032 },
      { id: "b", text: "second", rrfScore: 0.015 },
      { id: "c", text: "third", rrfScore: 0.005 },
    ];
    const result = await reranker.rerank("query", candidates, 2);
    expect(result).toHaveLength(2);
    expect(result[0].item.id).toBe("a");
    expect(result[0].score).toBeGreaterThan(result[1].score);
    expect(result[0].source).toBe("rrf");
  });

  it("gates weak candidates below minScore", async () => {
    const reranker = new NoopReranker();
    const scored = await reranker.rerank(
      "query",
      [
        { id: "weak1", text: "nope", rrfScore: 0.002 },
        { id: "weak2", text: "nope", rrfScore: 0.001 },
      ],
      5,
    );
    const gate = applyScoreGate(scored, 0.3);
    expect(gate.confident).toBe(false);
    expect(gate.accepted).toHaveLength(0);

    const strongScored = await reranker.rerank(
      "query",
      [{ id: "good", text: "yes", rrfScore: 0.025 }],
      5,
    );
    const strongGate = applyScoreGate(strongScored, 0.3);
    expect(strongGate.confident).toBe(true);
    expect(strongGate.accepted).toHaveLength(1);
  });

  it("boosts newer higher-priority versions on close relevance scores within bounded range", () => {
    const now = Date.parse("2026-12-30T00:00:00Z");
    const oldMult = computePriorityRecencyMultiplier(
      { id: "old", text: "old", priority: 3, version: 1, publishedAt: "2021-01-01" },
      now,
    );
    const newMult = computePriorityRecencyMultiplier(
      { id: "new", text: "new", priority: 9, version: 4, publishedAt: "2026-10-01" },
      now,
    );
    expect(newMult).toBeGreaterThan(oldMult);
    expect(oldMult).toBeGreaterThanOrEqual(0.92);
    expect(newMult).toBeLessThanOrEqual(1.25);

    const boosted = applyPriorityRecencyBoost(
      [
        {
          item: { id: "old", text: "old", priority: 3, version: 1, publishedAt: "2021-01-01" },
          score: 0.72,
          rawScore: 0.72,
          source: "rrf",
        },
        {
          item: { id: "new", text: "new", priority: 9, version: 4, publishedAt: "2026-10-01" },
          score: 0.7,
          rawScore: 0.7,
          source: "rrf",
        },
      ],
      now,
    );
    expect(boosted[0].item.id).toBe("new");
  });
});
