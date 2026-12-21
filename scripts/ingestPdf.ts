/**
 * CLI script to ingest a PDF into the Elite Dangerous knowledge base.
 *
 * Usage:
 *   ts-node scripts/ingestPdf.ts <url-or-path> [doc-id]
 *
 * Examples:
 *   ts-node scripts/ingestPdf.ts https://sinc.science/guides/.../BGS-Guide.pdf bgs-guide-2024
 *   ts-node scripts/ingestPdf.ts ./docs/ed-manual.pdf ed-manual
 */

import { ingestPdf } from '../utils/ai/ingest';
import path from 'path';

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.error('Usage: ts-node scripts/ingestPdf.ts <url-or-path> [doc-id]');
    process.exit(1);
  }

  const source = args[0];

  // Auto-derive a doc ID from the filename if not provided
  const defaultId = path.basename(source, path.extname(source))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const docId = args[1] ?? defaultId;

  console.log(`\n🚀 Starting ingestion`);
  console.log(`   Source : ${source}`);
  console.log(`   Doc ID : ${docId}\n`);

  const startTime = Date.now();

  await ingestPdf(source, docId);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n✅ Ingestion complete in ${elapsed}s`);
  process.exit(0);
}

main().catch((err) => {
  console.error('\n❌ Ingestion failed:', err.message);
  process.exit(1);
});
