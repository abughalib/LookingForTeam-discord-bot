import * as lancedb from "@lancedb/lancedb";
import path from "path";

const TABLE_NAME = "ed_knowledge";

// Resolve relative to project root (works whether run via ts-node or compiled dist/)
const PROJECT_ROOT = path.basename(path.resolve(__dirname, "..", "..")) === "dist"
  ? path.resolve(__dirname, "..", "..", "..")
  : path.resolve(__dirname, "..", "..");
const DB_PATH = path.join(PROJECT_ROOT, "data", "lancedb");

export interface DocumentChunk {
  id: string;
  text: string;
  vector: number[];
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

let dbPromise: Promise<lancedb.Connection> | null = null;
let cachedTable: lancedb.Table | null = null;

async function getDb(): Promise<lancedb.Connection> {
  if (!dbPromise) {
    dbPromise = lancedb.connect(DB_PATH).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/**
 * Opens and caches the LanceDB table for Elite Dangerous data.
 * Returns null if the table has not been created yet.
 */
export async function getVectorTable(): Promise<lancedb.Table | null> {
  if (cachedTable) return cachedTable;

  const db = await getDb();
  try {
    cachedTable = await db.openTable(TABLE_NAME);
    return cachedTable;
  } catch {
    return null;
  }
}

/**
 * Deletes any previously indexed chunks belonging to `docId` (idempotent re-ingestion).
 */
export async function deleteDocumentsByDocId(docId: string): Promise<void> {
  const table = await getVectorTable();
  if (!table) return;

  const escapedPrefix = docId.replace(/'/g, "''");
  await table.delete(`id LIKE '${escapedPrefix}-chunk-%'`);
}

/**
 * Inserts documents into the LanceDB vector store.
 */
export async function insertDocuments(
  documents: DocumentChunk[],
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
  console.log(`Inserted ${documents.length} chunks into Vector DB.`);
}

/**
 * Searches the vector DB for the most relevant chunks.
 */
export async function searchDocuments(
  queryVector: number[],
  limit: number = 3,
): Promise<any[]> {
  const table = await getVectorTable();
  if (!table) return [];

  const results = await table.search(queryVector).limit(limit).toArray();
  return results as any[];
}
