/**
 * CLI script to ingest PDF, Markdown, HTML, or text guides into LanceDB
 * with structured chunking, versioning/priority/supersession, optional
 * MacBook-only offline LLM enrichment, and a native BM25 FTS index.
 *
 * Examples:
 *   npx ts-node scripts/ingestPdf.ts --rebuild-index ./docs/bgs.pdf bgs-guide --title "BGS Guide" --tags bgs --version 4 --published-at 2026-06-01 --priority 9
 *   npx ts-node scripts/ingestPdf.ts --manifest docs/kb-sources.json --contextualize --hypothetical-questions
 *   npx ts-node scripts/ingestPdf.ts --dir ./docs/guides --tags bgs
 */

import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { deriveDocId, ingestDocument } from "../utils/ai/ingest";
import { loadKbManifest } from "../utils/ai/kbManifest";
import { dropKnowledgeTable, ensureFtsIndex } from "../utils/ai/vectorStore";

const SUPPORTED_EXTENSIONS = new Set([".pdf", ".md", ".markdown", ".txt", ".html", ".htm"]);

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function positionalArgs(args: string[]): string[] {
  const out: string[] = [];
  const valueFlags = new Set([
    "--manifest",
    "--dir",
    "--title",
    "--tags",
    "--patch-era",
    "--version",
    "--published-at",
    "--priority",
    "--supersedes",
  ]);
  for (let i = 0; i < args.length; i++) {
    if (valueFlags.has(args[i])) {
      i++;
      continue;
    }
    if (args[i].startsWith("--")) continue;
    out.push(args[i]);
  }
  return out;
}

function printUsage(): void {
  console.error(
    [
      "Usage:",
      "  npx ts-node scripts/ingestPdf.ts <url-or-path> [doc-id] [--title T] [--tags a,b] [--patch-era E] [--version N] [--published-at YYYY-MM-DD] [--priority 1-10] [--supersedes id1,id2] [--contextualize] [--hypothetical-questions] [--force]",
      "  npx ts-node scripts/ingestPdf.ts --manifest <file.json> [--contextualize] [--hypothetical-questions] [--force] [--rebuild-index]",
      "  npx ts-node scripts/ingestPdf.ts --dir <folder> [--tags a,b] [--patch-era E] [--version N] [--priority 1-10] [--contextualize] [--force]",
      "  npx ts-node scripts/ingestPdf.ts --rebuild-index",
    ].join("\n"),
  );
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }

  const force = hasFlag(args, "--force");
  const rebuildIndex = hasFlag(args, "--rebuild-index");
  const contextualize = hasFlag(args, "--contextualize");
  const hypotheticalQuestions = hasFlag(args, "--hypothetical-questions");
  const manifestPath = getFlagValue(args, "--manifest");
  const dirPath = getFlagValue(args, "--dir");
  const titleOverride = getFlagValue(args, "--title");
  const tagsRaw = getFlagValue(args, "--tags");
  const tags = tagsRaw
    ? tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    : [];
  const patchEra = getFlagValue(args, "--patch-era") ?? "timeless";
  const versionRaw = getFlagValue(args, "--version");
  const versionOverride = versionRaw ? Number(versionRaw) : undefined;
  const publishedAtOverride = getFlagValue(args, "--published-at");
  const priorityRaw = getFlagValue(args, "--priority");
  const priorityOverride = priorityRaw ? Number(priorityRaw) : undefined;
  const supersedesRaw = getFlagValue(args, "--supersedes");
  const supersedesOverride = supersedesRaw
    ? supersedesRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined;

  const startTime = Date.now();

  if (rebuildIndex && (manifestPath || dirPath || positionalArgs(args).length > 0)) {
    console.log("\n🧹 Dropping existing LanceDB table for clean rebuild...");
    await dropKnowledgeTable();
  }

  let totalChunks = 0;
  let ingestedCount = 0;
  let skippedCount = 0;

  if (manifestPath) {
    const manifest = await loadKbManifest(manifestPath);
    console.log(`\n📚 Ingesting ${manifest.sources.length} source(s) from ${manifestPath}\n`);
    for (const entry of manifest.sources) {
      const res = await ingestDocument({
        docId: entry.docId,
        source: entry.source,
        title: entry.title,
        tags: entry.tags ?? tags,
        patchEra: entry.patchEra ?? patchEra,
        version: entry.version ?? versionOverride ?? 1,
        publishedAt: entry.publishedAt ?? publishedAtOverride ?? "",
        priority: entry.priority ?? priorityOverride ?? 5,
        supersedes: entry.supersedes ?? supersedesOverride ?? [],
        contextualize,
        hypotheticalQuestions,
        force: force || rebuildIndex,
        skipFtsRebuild: true,
      });
      if (res.skipped) skippedCount++;
      else {
        ingestedCount++;
        totalChunks += res.chunkCount;
      }
    }
    await ensureFtsIndex(true);
  } else if (dirPath) {
    const resolvedDir = path.resolve(dirPath);
    const entries = await fs.readdir(resolvedDir, { withFileTypes: true });
    const files = entries
      .filter((e) => e.isFile() && SUPPORTED_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => path.join(resolvedDir, e.name))
      .sort();

    console.log(`\n📁 Ingesting ${files.length} file(s) from ${resolvedDir}\n`);
    for (const file of files) {
      const docId = deriveDocId(file);
      const res = await ingestDocument({
        docId,
        source: file,
        title: path.basename(file, path.extname(file)),
        tags,
        patchEra,
        version: versionOverride ?? 1,
        publishedAt: publishedAtOverride ?? "",
        priority: priorityOverride ?? 5,
        supersedes: [],
        contextualize,
        hypotheticalQuestions,
        force: force || rebuildIndex,
        skipFtsRebuild: true,
      });
      if (res.skipped) skippedCount++;
      else {
        ingestedCount++;
        totalChunks += res.chunkCount;
      }
    }
    await ensureFtsIndex(true);
  } else {
    const pos = positionalArgs(args);
    if (pos.length === 0 && rebuildIndex) {
      console.log("\n🔧 Rebuilding BM25 FTS index...");
      await ensureFtsIndex(true);
    } else if (pos.length === 0) {
      printUsage();
      process.exit(1);
    } else {
      const source = pos[0];
      const docId = pos[1] ?? deriveDocId(source);
      const res = await ingestDocument({
        docId,
        source,
        title: titleOverride ?? docId,
        tags,
        patchEra,
        version: versionOverride ?? 1,
        publishedAt: publishedAtOverride ?? "",
        priority: priorityOverride ?? 5,
        supersedes: supersedesOverride ?? [],
        contextualize,
        hypotheticalQuestions,
        force: force || rebuildIndex,
      });
      if (res.skipped) skippedCount++;
      else {
        ingestedCount++;
        totalChunks += res.chunkCount;
      }
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(
    `\n✅ Done in ${elapsed}s — ingested: ${ingestedCount}, skipped: ${skippedCount}, chunks stored: ${totalChunks}`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("\n❌ Ingestion failed:", err?.message ?? err);
  process.exit(1);
});
