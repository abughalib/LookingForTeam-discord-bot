/**
 * Declarative knowledge base manifest loader with versioning, priority, and
 * supersession support so newer Elite Dangerous guides always outrank older ones.
 */

import fs from "fs/promises";
import path from "path";

export interface KbManifestEntry {
  docId: string;
  source: string;
  title: string;
  tags?: string[];
  patchEra?: string;
  /** Sortable numeric version (e.g. 4 or 202606). Higher wins ties. */
  version?: number;
  /** ISO date string (e.g. "2026-06-01") for recency boosting & citations. */
  publishedAt?: string;
  /** Authority/priority tier 1..10 (default 5; official/latest guides = 8..10). */
  priority?: number;
  /** Optional older docIds to delete automatically when this document is ingested. */
  supersedes?: string[];
}

export interface KbManifest {
  sources: KbManifestEntry[];
}

export async function loadKbManifest(manifestPath: string): Promise<KbManifest> {
  const resolved = path.resolve(manifestPath);
  const raw = await fs.readFile(resolved, "utf-8");
  const parsed = JSON.parse(raw) as KbManifest;

  if (!parsed || !Array.isArray(parsed.sources)) {
    throw new Error(
      `Invalid KB manifest at "${resolved}": expected { "sources": [...] }.`,
    );
  }

  const baseDir = path.dirname(resolved);
  return {
    sources: parsed.sources.map((entry, idx) => {
      if (!entry.docId || !entry.source) {
        throw new Error(
          `Manifest entry #${idx} is missing required "docId" or "source".`,
        );
      }
      const isUrl = /^https?:\/\//i.test(entry.source);
      const source =
        isUrl || path.isAbsolute(entry.source)
          ? entry.source
          : path.resolve(baseDir, entry.source);
      return {
        ...entry,
        source,
        title: entry.title ?? entry.docId,
      };
    }),
  };
}
