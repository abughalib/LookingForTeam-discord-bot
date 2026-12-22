/**
 * Semantic PDF Ingestion Pipeline
 *
 * Algorithm:
 * 1. Download PDF (URL or local path) with timeout
 * 2. Extract and clean raw text via pdf-parse
 * 3. Split text into sentences
 * 4. Batch-embed all sentences via Ollama
 * 5. Compute cosine similarity between consecutive sentence embeddings
 * 6. Split into chunks where similarity drops below threshold (topic shift)
 * 7. Batch-embed final chunks, delete prior chunks for `docId`, and store in LanceDB
 */

import path from "path";
import { PDFParse } from "pdf-parse";
import { AppSettings } from "../settings";
import { batchGenerateEmbeddings } from "./embedding";
import {
  deleteDocumentsByDocId,
  DocumentChunk,
  insertDocuments,
} from "./vectorStore";

const SIMILARITY_THRESHOLD = 0.45;
const MIN_CHUNK_CHARS = 200;
const MAX_CHUNK_CHARS = 1800;
const EMBED_BATCH_SIZE = 64;

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

function splitIntoSentences(text: string): string[] {
  const protected_ = text.replace(
    /\b(e\.g\.|i\.e\.|etc\.|vs\.|Fig\.|No\.|Vol\.|ed\.|approx\.)/gi,
    (m) => m.replace(/\./g, "<DOT>"),
  );

  return protected_
    .replace(/([.!?])\s+/g, "$1\n")
    .replace(/\n{2,}/g, "\n")
    .split("\n")
    .map((s) => s.replace(/<DOT>/g, ".").trim())
    .filter((s) => s.length > 15);
}

function cleanPdfText(raw: string): string {
  return raw
    .replace(/(\w+)-\n(\w+)/g, "$1$2")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .replace(/^\s*\d+\s*$/gm, "")
    .trim();
}

async function loadPdf(source: string): Promise<Buffer> {
  if (source.startsWith("http://") || source.startsWith("https://")) {
    console.log(`[Ingest] Downloading PDF from: ${source}`);
    const res = await fetch(source, {
      signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Failed to download PDF: ${res.status} ${res.statusText}`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const fs = await import("fs/promises");
  console.log(`[Ingest] Reading PDF from: ${path.resolve(source)}`);
  return fs.readFile(path.resolve(source));
}

async function embedInBatches(texts: string[]): Promise<number[][]> {
  const allEmbeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const batchEmbs = await batchGenerateEmbeddings(batch);
    allEmbeddings.push(...batchEmbs);
    process.stdout.write(
      `\r  Progress: ${Math.min(i + EMBED_BATCH_SIZE, texts.length)}/${texts.length}`,
    );
  }
  process.stdout.write("\n");
  return allEmbeddings;
}

/**
 * Main ingestion function (idempotent per `docId`).
 */
export async function ingestPdf(source: string, docId: string): Promise<void> {
  const buffer = await loadPdf(source);
  const parser = new PDFParse({ data: buffer });
  let rawText: string;
  let totalPages: number;
  try {
    const parsed = await parser.getText();
    rawText = parsed.text;
    totalPages = parsed.total;
  } finally {
    await parser.destroy();
  }
  const cleanText = cleanPdfText(rawText);
  console.log(
    `[Ingest] Extracted ${cleanText.length} characters from PDF (${totalPages} pages).`,
  );

  const sentences = splitIntoSentences(cleanText);
  if (sentences.length === 0) {
    console.warn(`[Ingest] No usable sentences extracted from "${source}".`);
    return;
  }
  console.log(`[Ingest] Split into ${sentences.length} sentences.`);

  console.log(
    `[Ingest] Embedding ${sentences.length} sentences in batches of ${EMBED_BATCH_SIZE}...`,
  );
  const allEmbeddings = await embedInBatches(sentences);

  const chunks: string[] = [];
  let currentChunk: string[] = [sentences[0]];

  for (let i = 1; i < sentences.length; i++) {
    const sim = cosineSimilarity(allEmbeddings[i - 1], allEmbeddings[i]);
    const currentText = currentChunk.join(" ");
    const wouldBeText = `${currentText} ${sentences[i]}`;

    const shouldSplit =
      (sim < SIMILARITY_THRESHOLD && currentText.length >= MIN_CHUNK_CHARS) ||
      wouldBeText.length > MAX_CHUNK_CHARS;

    if (shouldSplit) {
      chunks.push(currentText.trim());
      currentChunk = [sentences[i]];
    } else {
      currentChunk.push(sentences[i]);
    }
  }
  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(" ").trim());
  }

  console.log(`[Ingest] Created ${chunks.length} semantic chunks.`);

  console.log(
    `[Ingest] Batch-embedding ${chunks.length} chunks in batches of ${EMBED_BATCH_SIZE}...`,
  );
  const chunkEmbeddings = await embedInBatches(chunks);

  const documents: DocumentChunk[] = chunks.map((chunkText, i) => ({
    id: `${docId}-chunk-${i}`,
    text: chunkText,
    vector: chunkEmbeddings[i],
    metadata: {
      source,
      docId,
      chunkIndex: i,
      totalChunks: chunks.length,
    },
  }));

  console.log(`[Ingest] Replacing any existing chunks for "${docId}"...`);
  await deleteDocumentsByDocId(docId);

  console.log("[Ingest] Storing documents in LanceDB...");
  await insertDocuments(documents);
  console.log(
    `[Ingest] Done! Stored ${documents.length} chunks from "${docId}".`,
  );
}
