/**
 * Structure-Aware, Multi-Format Knowledge Ingestion Pipeline
 *
 * Improvements over the original sentence-similarity splitter:
 * - Supports PDF (per-page tracking), Markdown, plain text, and HTML/web pages
 * - Preserves headings, bullet lists, and tables instead of flattening newlines
 * - Recursive structure-aware chunking with overlap (safe under 512-token BGE limit)
 * - Prepends contextual metadata (`searchText`) for both dense embeddings & BM25 FTS
 * - SHA-256 content hash skips unchanged documents on re-run
 * - Single embedding pass (no wasteful per-sentence embedding pass)
 * - Rebuilds LanceDB native Tantivy BM25 FTS index automatically
 */

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { PDFParse } from "pdf-parse";
import { AppSettings } from "../settings";
import { embedDocuments } from "./embedding";
import { generateChunkContext, generateHypotheticalQuestions } from "./enrich";
import {
  deleteDocumentsByDocId,
  ensureFtsIndex,
  getExistingDocMeta,
  insertDocuments,
  KnowledgeChunk,
} from "./vectorStore";

export const DEFAULT_CHUNK_CHARS = 1350; // ~330–380 tokens, safely under 512-token BGE cap
export const DEFAULT_OVERLAP_CHARS = 200; // ~50 tokens of boundary overlap
export const MIN_CHUNK_CHARS = 120;
const EMBED_BATCH_SIZE = 32;

export interface IngestOptions {
  docId: string;
  source: string;
  title?: string;
  tags?: string[];
  patchEra?: string;
  /** Sortable numeric version (e.g. 4 or 202612). Higher wins ties. */
  version?: number;
  /** ISO date string (e.g. "2026-06-01") used for recency boosting & citations. */
  publishedAt?: string;
  /** Priority / authority tier 1..10 (default 5). */
  priority?: number;
  /** Older docIds to delete automatically when this document is ingested. */
  supersedes?: string[];
  /** MacBook-only: prepend LLM-generated situational summary to searchText. */
  contextualize?: boolean;
  /** MacBook-only: generate 2–3 casual player questions per chunk for searchText. */
  hypotheticalQuestions?: boolean;
  force?: boolean;
  skipFtsRebuild?: boolean;
  maxChunkChars?: number;
  overlapChars?: number;
}

export interface IngestResult {
  docId: string;
  skipped: boolean;
  chunkCount: number;
  contentHash: string;
}

export interface ParsedPage {
  pageNumber: number;
  text: string;
}

export interface BuiltChunk {
  text: string;
  searchText: string;
  section: string;
  pageStart: number;
  pageEnd: number;
  chunkIndex: number;
  imagePaths: string[];
}

const IMAGE_ASSET_MARKER_RE = /\[ImageAsset:\s*([^\]]+?)\s*\]/gi;

/**
 * Extracts relative image asset paths referenced by `[ImageAsset: ...]` markers.
 */
export function extractImageAssetPaths(text: string): string[] {
  const found = new Set<string>();
  IMAGE_ASSET_MARKER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMAGE_ASSET_MARKER_RE.exec(text)) !== null) {
    const cleaned = match[1].trim().replace(/\\/g, "/");
    if (cleaned && !cleaned.includes("..") && !path.isAbsolute(cleaned)) {
      found.add(cleaned);
    }
  }
  return Array.from(found);
}

export function computeContentHash(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function deriveDocId(source: string): string {
  const cleanSource = source.split("?")[0].split("#")[0];
  return path
    .basename(cleanSource, path.extname(cleanSource))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "document";
}

/**
 * Cleans extracted text while preserving paragraph breaks, bullet lists, and tables.
 */
export function normalizeStructuredText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    // Strip embedded base64 data URIs (common in Word-exported Markdown)
    .replace(/!\[[^\]]*\]\(data:image\/[^;]+;base64,[A-Za-z0-9+/=\s]+\)/g, "")
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]{32,}/g, "")
    .replace(/(\p{L})-\n(\p{L})/gu, "$1$2") // rejoin hyphenated line wraps
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^\s*\d+\s*$/gm, "") // drop standalone page numbers
    // Drop PDF Table-of-Contents dot-leader lines (e.g. "Boom .......... 106")
    .replace(/^[^\n]{1,120}\.{6,}\s*\d+\s*$/gm, "")
    // Drop repeating PDF watermark lines
    .replace(/^\s*DRAFT\s+FOR\s+COMMENTS?\s*$/gim, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Strips script/style/nav boilerplate from HTML and preserves basic headings & list breaks.
 */
export function extractTextFromHtml(html: string): string {
  return normalizeStructuredText(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, "\n")
      .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl, inner) => {
        const hashes = "#".repeat(Number(lvl));
        return `\n\n${hashes} ${inner.replace(/<[^>]+>/g, " ").trim()}\n\n`;
      })
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<\/(p|div|tr|section|article|blockquote|li|ul|ol)>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<t[dh][^>]*>/gi, " | ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'"),
  );
}

const IGNORED_HEADING_RE =
  /^(?:draft(?:\s+for\s+comments?)?|table\s+of\s+contents|contents|copyright|license|acknowledgements?|index|appendix)$/i;

/**
 * Detects whether a standalone line looks like a Markdown or PDF section heading.
 */
export function detectHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 90) return null;
  if (IGNORED_HEADING_RE.test(trimmed)) return null;

  // Markdown heading: # Title, ## Subtitle
  const mdMatch = /^#{1,4}\s+(.+)$/.exec(trimmed);
  if (mdMatch) {
    return mdMatch[1].replace(/\s+#+\s*$/, "").trim();
  }

  // Numbered section heading: "2.1 Conflict Zones" or "3. War & Elections"
  if (/^\d+(?:\.\d+){0,2}\.?\s+[A-Z][\w\s&/'():-]{2,70}$/.test(trimmed) && !/[.!?]$/.test(trimmed)) {
    return trimmed;
  }

  // ALL-CAPS short heading common in PDF guides: "WAR AND ELECTIONS"
  if (
    trimmed.length >= 4 &&
    trimmed.length <= 60 &&
    /^[A-Z0-9\s&/'():-]+$/.test(trimmed) &&
    /[A-Z]{3}/.test(trimmed)
  ) {
    return trimmed;
  }

  return null;
}

interface TextBlock {
  text: string;
  section: string;
  pageNumber: number;
  isHeading: boolean;
}

function splitPagesIntoBlocks(pages: ParsedPage[]): TextBlock[] {
  const blocks: TextBlock[] = [];
  let activeSection = "";

  for (const page of pages) {
    const cleaned = normalizeStructuredText(page.text);
    if (!cleaned) continue;

    const rawParagraphs = cleaned.split(/\n{2,}/);
    for (const para of rawParagraphs) {
      const trimmed = para.trim();
      if (!trimmed) continue;

      const lines = trimmed.split("\n");
      // Check if the first line of a block is a heading followed by body text
      const firstHeading = detectHeading(lines[0]);
      if (firstHeading && lines.length === 1) {
        activeSection = firstHeading;
        blocks.push({
          text: firstHeading,
          section: activeSection,
          pageNumber: page.pageNumber,
          isHeading: true,
        });
        continue;
      }

      if (firstHeading && lines.length > 1) {
        activeSection = firstHeading;
        blocks.push({
          text: lines.slice(1).join("\n").trim(),
          section: activeSection,
          pageNumber: page.pageNumber,
          isHeading: false,
        });
        continue;
      }

      blocks.push({
        text: trimmed,
        section: activeSection,
        pageNumber: page.pageNumber,
        isHeading: false,
      });
    }
  }

  return blocks;
}

function splitOversizedBlock(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const pieces: string[] = [];
  // Prefer splitting on newline boundaries first (keeps tables/bullets intact)
  const lines = text.split("\n");
  let buffer = "";

  const pushSentenceSplit = (segment: string) => {
    const sentences = segment
      .replace(/\b(e\.g\.|i\.e\.|etc\.|vs\.|Fig\.|No\.|Vol\.|ed\.|approx\.)/gi, (m) =>
        m.replace(/\./g, "<DOT>"),
      )
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.replace(/<DOT>/g, ".").trim())
      .filter(Boolean);

    let sentBuf = "";
    for (const s of sentences) {
      if (s.length > maxChars) {
        if (sentBuf) {
          pieces.push(sentBuf.trim());
          sentBuf = "";
        }
        for (let i = 0; i < s.length; i += maxChars) {
          pieces.push(s.slice(i, i + maxChars).trim());
        }
        continue;
      }
      if (!sentBuf) {
        sentBuf = s;
      } else if (sentBuf.length + 1 + s.length <= maxChars) {
        sentBuf += ` ${s}`;
      } else {
        pieces.push(sentBuf.trim());
        sentBuf = s;
      }
    }
    if (sentBuf.trim()) pieces.push(sentBuf.trim());
  };

  for (const line of lines) {
    if (line.length > maxChars) {
      if (buffer.trim()) {
        pieces.push(buffer.trim());
        buffer = "";
      }
      pushSentenceSplit(line);
      continue;
    }

    if (!buffer) {
      buffer = line;
    } else if (buffer.length + 1 + line.length <= maxChars) {
      buffer += `\n${line}`;
    } else {
      pieces.push(buffer.trim());
      buffer = line;
    }
  }
  if (buffer.trim()) pieces.push(buffer.trim());

  return pieces;
}

function getOverlapTail(text: string, overlapChars: number): string {
  if (overlapChars <= 0 || text.length <= overlapChars) return "";
  const slice = text.slice(-overlapChars);
  // Start cleanly at the next whitespace/newline boundary
  const boundary = slice.search(/\s/);
  return boundary >= 0 && boundary < slice.length - 20
    ? slice.slice(boundary).trim()
    : slice.trim();
}

export function buildContextualHeader(meta: {
  title: string;
  section?: string;
  pageStart?: number;
  pageEnd?: number;
  tags?: string[];
  version?: number;
  publishedAt?: string;
}): string {
  const parts: string[] = [`Document: ${meta.title}`];
  if (meta.version && meta.version > 0) parts.push(`v${meta.version}`);
  if (meta.publishedAt) parts.push(`Updated: ${meta.publishedAt}`);
  if (meta.section) parts.push(`Section: ${meta.section}`);
  if (meta.pageStart && meta.pageStart > 0) {
    const pageLabel =
      meta.pageEnd && meta.pageEnd !== meta.pageStart
        ? `${meta.pageStart}-${meta.pageEnd}`
        : `${meta.pageStart}`;
    parts.push(`Page: ${pageLabel}`);
  }
  // Keep contextual header crisp — document-wide `tags` live in their own column
  // so repeating tags like "economy, states, conflicts" don't pollute BM25 on every chunk.
  return `[${parts.join(" | ")}]`;
}

/**
 * Pure structure-aware chunker (easy to unit-test with zero network/Ollama calls).
 */
export function chunkPages(
  pages: ParsedPage[],
  meta: {
    title: string;
    tags?: string[];
    version?: number;
    publishedAt?: string;
    maxChunkChars?: number;
    overlapChars?: number;
  },
): BuiltChunk[] {
  const maxChunkChars = meta.maxChunkChars ?? DEFAULT_CHUNK_CHARS;
  const overlapChars = meta.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  const blocks = splitPagesIntoBlocks(pages);

  const rawChunks: Array<{
    text: string;
    section: string;
    pageStart: number;
    pageEnd: number;
  }> = [];

  let currentParts: string[] = [];
  let currentLen = 0;
  let currentSection = "";
  let pageStart = 0;
  let pageEnd = 0;

  const flush = (carryOverlap: boolean) => {
    const joined = currentParts.join("\n\n").trim();
    if (!joined) return;
    rawChunks.push({ text: joined, section: currentSection, pageStart, pageEnd });

    if (carryOverlap && overlapChars > 0) {
      const tail = getOverlapTail(joined, overlapChars);
      currentParts = tail ? [tail] : [];
      currentLen = tail.length;
      pageStart = pageEnd;
    } else {
      currentParts = [];
      currentLen = 0;
      pageStart = 0;
      pageEnd = 0;
    }
  };

  for (const block of blocks) {
    if (block.isHeading) {
      // Flush any buffered content from the previous section so headings never bleed across topics
      if (currentLen > 0) {
        flush(false);
      }
      currentSection = block.section;
      continue;
    }

    // If section changed mid-flow, flush cleanly without overlapping across sections
    if (currentLen > 0 && block.section && block.section !== currentSection) {
      flush(false);
      currentSection = block.section;
    }

    if (!currentSection) currentSection = block.section;
    const pieces = splitOversizedBlock(block.text, maxChunkChars);

    for (const piece of pieces) {
      const sepLen = currentParts.length > 0 ? 2 : 0;
      if (currentParts.length > 0 && currentLen + sepLen + piece.length > maxChunkChars) {
        flush(true);
        if (!currentSection) currentSection = block.section;
      }

      if (pageStart === 0) pageStart = block.pageNumber;
      pageEnd = block.pageNumber;
      currentParts.push(piece);
      currentLen += (currentParts.length > 1 ? 2 : 0) + piece.length;
    }
  }

  flush(false);

  // Merge tiny trailing fragments ONLY within the same section
  if (rawChunks.length > 1) {
    const last = rawChunks[rawChunks.length - 1];
    const prev = rawChunks[rawChunks.length - 2];
    if (
      last.section === prev.section &&
      last.text.length < MIN_CHUNK_CHARS &&
      prev.text.length + 2 + last.text.length <= maxChunkChars + 200
    ) {
      prev.text = `${prev.text}\n\n${last.text}`;
      prev.pageEnd = Math.max(prev.pageEnd, last.pageEnd);
      rawChunks.pop();
    }
  }

  return rawChunks.map((chunk, idx) => {
    const header = buildContextualHeader({
      title: meta.title,
      section: chunk.section,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      tags: meta.tags,
      version: meta.version,
      publishedAt: meta.publishedAt,
    });
    const imagePaths = extractImageAssetPaths(chunk.text);
    return {
      text: chunk.text,
      searchText: `${header}\n${chunk.text}`,
      section: chunk.section,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      chunkIndex: idx,
      imagePaths,
    };
  });
}

async function loadSource(source: string): Promise<{ buffer: Buffer; contentType: string }> {
  if (source.startsWith("http://") || source.startsWith("https://")) {
    console.log(`[Ingest] Downloading: ${source}`);
    const res = await fetch(source, {
      signal: AbortSignal.timeout(AppSettings.AI_REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Failed to download source: ${res.status} ${res.statusText}`);
    }
    return {
      buffer: Buffer.from(await res.arrayBuffer()),
      contentType: res.headers.get("content-type") ?? "",
    };
  }

  const resolved = path.resolve(source);
  console.log(`[Ingest] Reading: ${resolved}`);
  return {
    buffer: await fs.readFile(resolved),
    contentType: "",
  };
}

function detectFormat(source: string, contentType: string): "pdf" | "html" | "md" | "txt" {
  const lowerSrc = source.split("?")[0].split("#")[0].toLowerCase();
  const lowerCt = contentType.toLowerCase();

  if (lowerSrc.endsWith(".pdf") || lowerCt.includes("application/pdf")) return "pdf";
  if (
    lowerSrc.endsWith(".html") ||
    lowerSrc.endsWith(".htm") ||
    lowerCt.includes("text/html")
  ) {
    return "html";
  }
  if (lowerSrc.endsWith(".md") || lowerSrc.endsWith(".markdown")) return "md";
  return "txt";
}

async function parsePdfPages(buffer: Buffer): Promise<ParsedPage[]> {
  const parser = new PDFParse({ data: buffer });
  try {
    const parsed = await parser.getText();
    if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
      return parsed.pages.map((p: any, idx: number) => ({
        pageNumber: Number(p?.num ?? idx + 1),
        text: String(p?.text ?? ""),
      }));
    }
    return [{ pageNumber: 1, text: parsed.text ?? "" }];
  } finally {
    await parser.destroy();
  }
}

async function embedInBatches(texts: string[]): Promise<number[][]> {
  const allEmbeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const batchEmbs = await embedDocuments(batch);
    allEmbeddings.push(...batchEmbs);
    process.stdout.write(
      `\r  Embedding: ${Math.min(i + EMBED_BATCH_SIZE, texts.length)}/${texts.length}`,
    );
  }
  process.stdout.write("\n");
  return allEmbeddings;
}

/**
 * Ingests a PDF, Markdown, HTML, or plain text document into LanceDB.
 * Idempotent per `docId` and skips unchanged content via SHA-256 hash.
 */
export async function ingestDocument(options: IngestOptions): Promise<IngestResult> {
  const {
    docId,
    source,
    title = docId,
    tags = [],
    patchEra = "timeless",
    version = 1,
    publishedAt = "",
    priority = 5,
    supersedes = [],
    contextualize = false,
    hypotheticalQuestions = false,
    force = false,
    skipFtsRebuild = false,
    maxChunkChars = DEFAULT_CHUNK_CHARS,
    overlapChars = DEFAULT_OVERLAP_CHARS,
  } = options;

  const clampedPriority = Math.min(10, Math.max(1, Math.round(priority)));
  const safeVersion = Number.isFinite(version) && version > 0 ? version : 1;

  // Hard supersession: retire any older docIds replaced by this version
  for (const oldDocId of supersedes) {
    const trimmedOld = oldDocId.trim();
    if (trimmedOld && trimmedOld !== docId) {
      console.log(`[Ingest] Retiring superseded document "${trimmedOld}" -> "${docId}"`);
      await deleteDocumentsByDocId(trimmedOld);
    }
  }

  const { buffer, contentType } = await loadSource(source);
  const contentHash = computeContentHash(buffer);

  if (!force && !contextualize && !hypotheticalQuestions) {
    const existing = await getExistingDocMeta(docId);
    if (
      existing &&
      existing.contentHash === contentHash &&
      existing.version === safeVersion &&
      existing.priority === clampedPriority
    ) {
      console.log(
        `[Ingest] Skipping "${docId}" (unchanged hash, v${safeVersion}, priority=${clampedPriority}).`,
      );
      return { docId, skipped: true, chunkCount: 0, contentHash };
    }
  }

  const format = detectFormat(source, contentType);
  let pages: ParsedPage[];
  switch (format) {
    case "pdf":
      pages = await parsePdfPages(buffer);
      break;
    case "html":
      pages = [{ pageNumber: 0, text: extractTextFromHtml(buffer.toString("utf-8")) }];
      break;
    case "md":
    case "txt":
      pages = [{ pageNumber: 0, text: buffer.toString("utf-8") }];
      break;
  }

  const builtChunks = chunkPages(pages, {
    title,
    tags,
    version: safeVersion,
    publishedAt,
    maxChunkChars,
    overlapChars,
  });

  if (builtChunks.length === 0) {
    console.warn(`[Ingest] No usable chunks extracted from "${source}".`);
    return { docId, skipped: false, chunkCount: 0, contentHash };
  }

  console.log(
    `[Ingest] "${docId}" (${format}, v${safeVersion}, priority=${clampedPriority}) -> ` +
      `${builtChunks.length} structured chunks (from ${pages.length} page(s)).`,
  );

  // Optional MacBook-only offline LLM enrichment (0 MB runtime cost on server)
  if (contextualize || hypotheticalQuestions) {
    console.log(
      `[Ingest] Enriching ${builtChunks.length} chunks ` +
        `(contextualize=${contextualize}, questions=${hypotheticalQuestions})...`,
    );
    for (let i = 0; i < builtChunks.length; i++) {
      const chunk = builtChunks[i];
      const extras: string[] = [];

      if (contextualize) {
        const ctx = await generateChunkContext({
          title,
          section: chunk.section,
          chunkText: chunk.text,
        });
        if (ctx) extras.push(`Context: ${ctx}`);
      }

      if (hypotheticalQuestions) {
        const qs = await generateHypotheticalQuestions({
          title,
          section: chunk.section,
          chunkText: chunk.text,
        });
        if (qs.length > 0) extras.push(`Related questions: ${qs.join(" | ")}`);
      }

      if (extras.length > 0) {
        const firstNl = chunk.searchText.indexOf("\n");
        const headerLine = firstNl >= 0 ? chunk.searchText.slice(0, firstNl) : "";
        const body = firstNl >= 0 ? chunk.searchText.slice(firstNl + 1) : chunk.searchText;
        chunk.searchText = [headerLine, ...extras, body].filter(Boolean).join("\n");
      }

      process.stdout.write(`\r  Enriching: ${i + 1}/${builtChunks.length}`);
    }
    process.stdout.write("\n");
  }

  const embeddings = await embedInBatches(builtChunks.map((c) => c.searchText));

  const documents: KnowledgeChunk[] = builtChunks.map((chunk, idx) => ({
    id: `${docId}-chunk-${idx}`,
    docId,
    title,
    source,
    section: chunk.section,
    tags: tags.join(","),
    patchEra,
    version: safeVersion,
    publishedAt,
    priority: clampedPriority,
    supersedes: supersedes.join(","),
    imagePaths: chunk.imagePaths.join(","),
    pageStart: chunk.pageStart,
    pageEnd: chunk.pageEnd,
    chunkIndex: chunk.chunkIndex,
    contentHash,
    text: chunk.text,
    searchText: chunk.searchText,
    vector: embeddings[idx],
  }));

  console.log(`[Ingest] Replacing existing chunks for "${docId}"...`);
  await deleteDocumentsByDocId(docId);
  await insertDocuments(documents);

  if (!skipFtsRebuild) {
    await ensureFtsIndex(true);
  }

  console.log(`[Ingest] Done! Stored ${documents.length} chunks for "${docId}".`);
  return {
    docId,
    skipped: false,
    chunkCount: documents.length,
    contentHash,
  };
}

/**
 * Backwards-compatible wrapper for existing callers of `ingestPdf(source, docId)`.
 */
export async function ingestPdf(source: string, docId: string): Promise<void> {
  await ingestDocument({ source, docId });
}
