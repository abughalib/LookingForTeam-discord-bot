/**
 * LanceDB embedded vector + BM25 full-text store for Elite Dangerous knowledge.
 *
 * Supports:
 * - Flat typed Arrow schema (avoids nested struct mismatch errors)
 * - Native Tantivy BM25 FTS index on `searchText`
 * - Hybrid search (Dense Vector + BM25 FTS fused via built-in Rust RRFReranker)
 * - Adjacent chunk expansion for boundary context
 * - `checkoutLatest()` so live re-ingestion reflects without bot restarts
 * - Graceful fallback if an older legacy table exists before `--rebuild-index`
 */

import * as lancedb from "@lancedb/lancedb";
import path from "path";
import type { RerankCandidate } from "./reranker";

const TABLE_NAME = "ed_knowledge";
const FTS_COLUMN = "searchText";

// Resolve relative to project root (works whether run via ts-node or compiled dist/)
const PROJECT_ROOT =
  path.basename(path.resolve(__dirname, "..", "..")) === "dist"
    ? path.resolve(__dirname, "..", "..", "..")
    : path.resolve(__dirname, "..", "..");
const DB_PATH = path.join(PROJECT_ROOT, "data", "lancedb");

export interface KnowledgeChunk extends RerankCandidate {
  id: string;
  docId: string;
  title: string;
  source: string;
  section: string;
  tags: string;
  patchEra: string;
  version: number;
  publishedAt: string;
  priority: number;
  supersedes: string;
  imagePaths: string;
  pageStart: number;
  pageEnd: number;
  chunkIndex: number;
  contentHash: string;
  text: string;
  searchText: string;
  vector: number[];
  [key: string]: unknown;
}

/** Backwards-compatible alias for callers still importing DocumentChunk. */
export type DocumentChunk = {
  id: string;
  text: string;
  vector: number[];
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
};

export interface RetrievedChunk extends RerankCandidate {
  id: string;
  docId: string;
  title: string;
  source: string;
  section: string;
  tags: string;
  patchEra: string;
  version: number;
  publishedAt: string;
  priority: number;
  supersedes: string;
  imagePaths: string;
  pageStart: number;
  pageEnd: number;
  chunkIndex: number;
  text: string;
  searchText: string;
  rrfScore?: number;
  distance?: number;
  ftsScore?: number;
}

let dbPromise: Promise<lancedb.Connection> | null = null;
let cachedTable: lancedb.Table | null = null;
let cachedRrfReranker: Promise<lancedb.rerankers.RRFReranker> | null = null;
let warnedDimensionMismatch = false;
let warnedLegacySchema = false;

async function getDb(): Promise<lancedb.Connection> {
  if (!dbPromise) {
    dbPromise = lancedb.connect(DB_PATH).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function getRrfReranker(k: number = 60): Promise<lancedb.rerankers.RRFReranker> {
  if (!cachedRrfReranker) {
    cachedRrfReranker = lancedb.rerankers.RRFReranker.create(k).catch((err) => {
      cachedRrfReranker = null;
      throw err;
    });
  }
  return cachedRrfReranker;
}

export function escapeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}

function normalizeRow(row: any): RetrievedChunk {
  const meta = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const id = String(row?.id ?? "");
  const docId = String(row?.docId ?? meta.docId ?? id.replace(/-chunk-\d+$/, ""));
  const source = String(row?.source ?? meta.source ?? "local-kb");
  const title = String(row?.title ?? meta.title ?? docId);
  const text = String(row?.text ?? "");
  const searchText = String(row?.searchText ?? text);

  return {
    id,
    docId,
    title,
    source,
    section: String(row?.section ?? meta.section ?? ""),
    tags: String(row?.tags ?? meta.tags ?? ""),
    patchEra: String(row?.patchEra ?? meta.patchEra ?? "timeless"),
    version: Number(row?.version ?? meta.version ?? 1) || 1,
    publishedAt: String(row?.publishedAt ?? meta.publishedAt ?? ""),
    priority: Number(row?.priority ?? meta.priority ?? 5) || 5,
    supersedes: String(row?.supersedes ?? meta.supersedes ?? ""),
    imagePaths: String(row?.imagePaths ?? meta.imagePaths ?? ""),
    pageStart: Number(row?.pageStart ?? meta.pageStart ?? 0),
    pageEnd: Number(row?.pageEnd ?? meta.pageEnd ?? 0),
    chunkIndex: Number(row?.chunkIndex ?? meta.chunkIndex ?? 0),
    text,
    searchText,
    rrfScore:
      typeof row?._relevance_score === "number" ? row._relevance_score : undefined,
    distance: typeof row?._distance === "number" ? row._distance : undefined,
    ftsScore: typeof row?._score === "number" ? row._score : undefined,
  };
}

/**
 * Opens and caches the LanceDB table, checking out the latest version
 * so concurrent ingestion scripts become visible without restarting the bot.
 */
export async function getVectorTable(
  refresh: boolean = true,
): Promise<lancedb.Table | null> {
  if (cachedTable) {
    if (refresh) {
      await cachedTable.checkoutLatest().catch(() => {
        cachedTable = null;
      });
    }
    if (cachedTable) return cachedTable;
  }

  const db = await getDb();
  try {
    cachedTable = await db.openTable(TABLE_NAME);
    return cachedTable;
  } catch {
    return null;
  }
}

async function hasFlatSchema(table: lancedb.Table): Promise<boolean> {
  try {
    const schema = await table.schema();
    const names = new Set(schema.fields.map((f) => f.name));
    return names.has("docId") && names.has(FTS_COLUMN);
  } catch {
    return false;
  }
}

async function checkVectorDimension(
  table: lancedb.Table,
  queryVector: number[],
): Promise<void> {
  if (warnedDimensionMismatch) return;
  try {
    const schema = await table.schema();
    const vecField = schema.fields.find((f) => f.name === "vector");
    const listSize = (vecField?.type as any)?.listSize;
    if (
      typeof listSize === "number" &&
      listSize > 0 &&
      listSize !== queryVector.length
    ) {
      warnedDimensionMismatch = true;
      console.error(
        `[VectorDB] Embedding dimension mismatch! Table expects ${listSize}, query vector has ${queryVector.length}. ` +
          `Re-ingest your docs with: npx ts-node scripts/ingestPdf.ts --rebuild-index`,
      );
    }
  } catch {
    // Non-fatal schema probe
  }
}

/**
 * Builds or replaces the native Tantivy BM25 FTS index on `searchText`.
 */
export async function ensureFtsIndex(replace: boolean = true): Promise<boolean> {
  const table = await getVectorTable();
  if (!table) return false;

  const isFlat = await hasFlatSchema(table);
  const column = isFlat ? FTS_COLUMN : "text";

  try {
    await table.createIndex(column, {
      config: lancedb.Index.fts({
        withPosition: true,
        baseTokenizer: "simple",
        language: "English",
        lowercase: true,
        stem: true,
        removeStopWords: true,
        asciiFolding: true,
      }),
      replace,
    });
    console.log(`[VectorDB] BM25 FTS index ready on column "${column}".`);
    return true;
  } catch (error: any) {
    console.warn(`[VectorDB] Could not build FTS index on "${column}":`, error?.message ?? error);
    return false;
  }
}

/**
 * Returns stored version metadata (hash, version, priority) for a `docId`.
 */
export async function getExistingDocMeta(
  docId: string,
): Promise<{ contentHash: string; version: number; priority: number } | null> {
  const table = await getVectorTable();
  if (!table) return null;
  if (!(await hasFlatSchema(table))) return null;

  try {
    const schema = await table.schema();
    const names = new Set(schema.fields.map((f) => f.name));
    const cols = ["contentHash"];
    if (names.has("version")) cols.push("version");
    if (names.has("priority")) cols.push("priority");

    const rows = await table
      .query()
      .where(`docId = '${escapeSqlString(docId)}'`)
      .select(cols)
      .limit(1)
      .toArray();
    if (rows.length === 0) return null;
    const row = rows[0] as any;
    const hash = typeof row?.contentHash === "string" ? row.contentHash : "";
    if (!hash) return null;
    return {
      contentHash: hash,
      version: Number(row?.version ?? 1) || 1,
      priority: Number(row?.priority ?? 5) || 5,
    };
  } catch {
    return null;
  }
}

/**
 * Returns the stored SHA-256 content hash for a `docId`, or null if absent.
 */
export async function getExistingDocHash(docId: string): Promise<string | null> {
  const meta = await getExistingDocMeta(docId);
  return meta?.contentHash ?? null;
}

/**
 * Deletes any previously indexed chunks belonging to `docId`.
 */
export async function deleteDocumentsByDocId(docId: string): Promise<void> {
  const table = await getVectorTable();
  if (!table) return;

  const escaped = escapeSqlString(docId);
  if (await hasFlatSchema(table)) {
    await table.delete(`docId = '${escaped}'`);
  } else {
    await table.delete(`id LIKE '${escaped}-chunk-%'`);
  }
}

/**
 * Drops the knowledge base table completely (used with `--rebuild-index`).
 */
export async function dropKnowledgeTable(): Promise<void> {
  const db = await getDb();
  const names = await db.tableNames();
  if (names.includes(TABLE_NAME)) {
    await db.dropTable(TABLE_NAME);
    console.log(`[VectorDB] Dropped table "${TABLE_NAME}".`);
  }
  cachedTable = null;
  warnedDimensionMismatch = false;
  warnedLegacySchema = false;
}

/**
 * Inserts structured chunks into LanceDB.
 */
export async function insertDocuments(
  documents: Array<KnowledgeChunk | DocumentChunk>,
): Promise<void> {
  if (documents.length === 0) return;

  const db = await getDb();
  const tableNames = await db.tableNames();

  if (tableNames.includes(TABLE_NAME)) {
    const table = await db.openTable(TABLE_NAME);
    await table.add(documents);
    cachedTable = table;
  } else {
    cachedTable = await db.createTable(TABLE_NAME, documents);
  }
  console.log(`[VectorDB] Inserted ${documents.length} chunks into "${TABLE_NAME}".`);
}

/**
 * Dense vector-only search (used for fallback & eval comparisons).
 */
export async function searchDocuments(
  queryVector: number[],
  limit: number = 5,
): Promise<RetrievedChunk[]> {
  const table = await getVectorTable();
  if (!table) return [];

  await checkVectorDimension(table, queryVector);

  const results = await table.search(queryVector).limit(limit).toArray();
  return results.map(normalizeRow);
}

/**
 * BM25 full-text search (used for eval comparisons & exact-term fallback).
 */
export async function ftsSearchDocuments(
  ftsQuery: string,
  limit: number = 25,
): Promise<RetrievedChunk[]> {
  const table = await getVectorTable();
  if (!table) return [];

  const isFlat = await hasFlatSchema(table);
  const column = isFlat ? FTS_COLUMN : "text";
  const cleaned = ftsQuery.trim();
  if (!cleaned) return [];

  try {
    const results = await table
      .search(cleaned, "fts", [column])
      .limit(limit)
      .toArray();
    return results.map(normalizeRow);
  } catch (error: any) {
    console.warn(`[VectorDB] FTS search unavailable:`, error?.message ?? error);
    return [];
  }
}

/**
 * Native LanceDB Hybrid Search combining dense vector similarity + BM25 FTS
 * fused with Reciprocal Rank Fusion (Rust RRFReranker).
 *
 * Gracefully degrades to dense vector search if an FTS index or flat schema
 * has not been built yet.
 */
export async function hybridSearchDocuments(
  queryVector: number[],
  ftsQuery: string,
  options: {
    limit?: number;
    vectorCandidates?: number;
    ftsCandidates?: number;
    filter?: string;
    rrfK?: number;
  } = {},
): Promise<{ results: RetrievedChunk[]; mode: "hybrid" | "vector" }> {
  const table = await getVectorTable();
  if (!table) return { results: [], mode: "vector" };

  await checkVectorDimension(table, queryVector);

  const limit = options.limit ?? 20;
  const isFlat = await hasFlatSchema(table);

  if (!isFlat && !warnedLegacySchema) {
    warnedLegacySchema = true;
    console.warn(
      `[VectorDB] Legacy table schema detected (missing docId/searchText). ` +
        `Re-ingest with "--rebuild-index" to enable full Hybrid Search & page citations.`,
    );
  }

  const trimmedFts = ftsQuery.trim();
  if (trimmedFts) {
    try {
      const rrf = await getRrfReranker(options.rrfK ?? 60);
      let queryBuilder = table
        .query()
        .nearestTo(queryVector)
        .fullTextSearch(trimmedFts, {
          columns: [isFlat ? FTS_COLUMN : "text"],
        })
        .rerank(rrf)
        .limit(limit);

      if (options.filter) {
        queryBuilder = queryBuilder.where(options.filter);
      }

      const raw = await queryBuilder.toArray();
      return { results: raw.map(normalizeRow), mode: "hybrid" };
    } catch (error: any) {
      console.warn(
        `[VectorDB] Hybrid search fell back to vector-only (${error?.message ?? error}).`,
      );
    }
  }

  let fallbackQuery = table.query().nearestTo(queryVector).limit(limit);
  if (options.filter) {
    fallbackQuery = fallbackQuery.where(options.filter);
  }
  const raw = await fallbackQuery.toArray();
  return { results: raw.map(normalizeRow), mode: "vector" };
}

/**
 * Fetches neighboring chunks (±window) from the same document for richer context.
 */
export async function getAdjacentChunks(
  docId: string,
  chunkIndex: number,
  window: number = 1,
): Promise<RetrievedChunk[]> {
  const table = await getVectorTable();
  if (!table) return [];
  if (!(await hasFlatSchema(table))) return [];

  const minIdx = Math.max(0, chunkIndex - window);
  const maxIdx = chunkIndex + window;
  try {
    const raw = await table
      .query()
      .where(
        `docId = '${escapeSqlString(docId)}' AND chunkIndex >= ${minIdx} AND chunkIndex <= ${maxIdx}`,
      )
      .toArray();
    return raw
      .map(normalizeRow)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  } catch {
    return [];
  }
}

/**
 * Returns basic KB stats (table existence, row count, schema type).
 */
export async function getKnowledgeBaseStats(): Promise<{
  exists: boolean;
  rows: number;
  flatSchema: boolean;
}> {
  const table = await getVectorTable();
  if (!table) return { exists: false, rows: 0, flatSchema: false };
  const [rows, flatSchema] = await Promise.all([
    table.countRows().catch(() => 0),
    hasFlatSchema(table),
  ]);
  return { exists: true, rows, flatSchema };
}
