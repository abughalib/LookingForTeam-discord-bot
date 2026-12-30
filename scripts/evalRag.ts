/**
 * Retrieval evaluation benchmark comparing:
 *   1. Vector-Only (dense cosine)
 *   2. BM25-Only (LanceDB Tantivy FTS)
 *   3. Hybrid (Vector + BM25 → Rust RRF)
 *   4. Hybrid + Rerank (uses AI_RERANKER=onnx|none)
 *
 * Usage:
 *   npx ts-node scripts/evalRag.ts [path-to-golden.jsonl]
 */

import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { embedQuery } from "../utils/ai/embedding";
import { expandQueryForFts } from "../utils/ai/queryProcessor";
import { getReranker } from "../utils/ai/reranker";
import {
  ftsSearchDocuments,
  getKnowledgeBaseStats,
  hybridSearchDocuments,
  RetrievedChunk,
  searchDocuments,
} from "../utils/ai/vectorStore";

interface GoldenEntry {
  question: string;
  expectKeywords: string[];
  expectDocId?: string;
  topic?: string;
}

interface ModeMetrics {
  name: string;
  hitAt3: number;
  hitAt5: number;
  mrr: number;
  p50Ms: number;
  p95Ms: number;
}

function isHit(chunk: RetrievedChunk, entry: GoldenEntry): boolean {
  if (entry.expectDocId && chunk.docId !== entry.expectDocId) return false;
  const hay = `${chunk.searchText}\n${chunk.text}`.toLowerCase();
  const matched = entry.expectKeywords.filter((kw) =>
    hay.includes(kw.toLowerCase()),
  ).length;
  // Require at least half (rounded up) of expected keywords in the chunk
  const required = Math.max(1, Math.ceil(entry.expectKeywords.length / 2));
  return matched >= required;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarize(
  name: string,
  ranks: Array<number | null>,
  latencies: number[],
): ModeMetrics {
  const n = ranks.length || 1;
  const hitAt3 = ranks.filter((r) => r !== null && r <= 3).length / n;
  const hitAt5 = ranks.filter((r) => r !== null && r <= 5).length / n;
  const mrr =
    ranks.reduce<number>((acc, r) => acc + (r !== null ? 1 / r : 0), 0) / n;
  return {
    name,
    hitAt3,
    hitAt5,
    mrr,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
  };
}

function findFirstRank(chunks: RetrievedChunk[], entry: GoldenEntry): number | null {
  for (let i = 0; i < chunks.length; i++) {
    if (isHit(chunks[i], entry)) return i + 1;
  }
  return null;
}

async function main() {
  const filePath = path.resolve(
    process.argv[2] ?? path.join("tests", "eval", "rag_golden.jsonl"),
  );
  const stats = await getKnowledgeBaseStats();
  if (!stats.exists || stats.rows === 0) {
    console.error(
      "Knowledge base is empty. Ingest documents first with scripts/ingestPdf.ts",
    );
    process.exit(1);
  }

  console.log(
    `KB Stats: ${stats.rows} chunks | flatSchema=${stats.flatSchema} | eval=${filePath}`,
  );

  const raw = await fs.readFile(filePath, "utf-8");
  const entries: GoldenEntry[] = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as GoldenEntry);

  const reranker = getReranker();
  console.log(`Evaluating ${entries.length} questions (reranker=${reranker.name})...\n`);

  const modes: Record<
    string,
    { ranks: Array<number | null>; latencies: number[] }
  > = {
    "Vector-Only": { ranks: [], latencies: [] },
    "BM25-Only": { ranks: [], latencies: [] },
    "Hybrid (RRF)": { ranks: [], latencies: [] },
    [`Hybrid + ${reranker.name}`]: { ranks: [], latencies: [] },
  };

  for (const entry of entries) {
    const ftsQuery = expandQueryForFts(entry.question);

    const tVec0 = performance.now();
    const qVec = await embedQuery(entry.question);
    const vecResults = await searchDocuments(qVec, 10);
    const tVec1 = performance.now();
    modes["Vector-Only"].ranks.push(findFirstRank(vecResults, entry));
    modes["Vector-Only"].latencies.push(tVec1 - tVec0);

    const tFts0 = performance.now();
    const ftsResults = await ftsSearchDocuments(ftsQuery, 10);
    const tFts1 = performance.now();
    modes["BM25-Only"].ranks.push(findFirstRank(ftsResults, entry));
    modes["BM25-Only"].latencies.push(tFts1 - tFts0);

    const tHyb0 = performance.now();
    const { results: hybResults } = await hybridSearchDocuments(qVec, ftsQuery, {
      limit: 20,
    });
    const tHyb1 = performance.now();
    modes["Hybrid (RRF)"].ranks.push(findFirstRank(hybResults.slice(0, 10), entry));
    modes["Hybrid (RRF)"].latencies.push(tHyb1 - tHyb0);

    const tRr0 = performance.now();
    const reranked = await reranker.rerank(entry.question, hybResults, 10);
    const tRr1 = performance.now();
    const rrChunks = reranked.map((r) => r.item);
    modes[`Hybrid + ${reranker.name}`].ranks.push(findFirstRank(rrChunks, entry));
    modes[`Hybrid + ${reranker.name}`].latencies.push((tHyb1 - tHyb0) + (tRr1 - tRr0));
  }

  console.log(
    "Mode".padEnd(28) +
      "Hit@3".padEnd(10) +
      "Hit@5".padEnd(10) +
      "MRR".padEnd(10) +
      "p50 (ms)".padEnd(11) +
      "p95 (ms)",
  );
  console.log("-".repeat(79));
  for (const [name, data] of Object.entries(modes)) {
    const m = summarize(name, data.ranks, data.latencies);
    console.log(
      m.name.padEnd(28) +
        `${(m.hitAt3 * 100).toFixed(1)}%`.padEnd(10) +
        `${(m.hitAt5 * 100).toFixed(1)}%`.padEnd(10) +
        m.mrr.toFixed(3).padEnd(10) +
        m.p50Ms.toFixed(0).padEnd(11) +
        m.p95Ms.toFixed(0),
    );
  }
}

main().catch((err) => {
  console.error("Eval failed:", err);
  process.exit(1);
});
