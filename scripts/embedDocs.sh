#!/usr/bin/env bash
# Embed & index all Elite Dangerous documents listed in a KB manifest into LanceDB.
# Loads `.env` automatically (via dotenv in ingestPdf.ts) and supports optional
# rebuild, offline LLM enrichment, and immediate retrieval benchmarking.
#
# Usage:
#   ./scripts/embedDocs.sh                        # incremental ingest (skips unchanged)
#   ./scripts/embedDocs.sh --rebuild              # drop & rebuild table + FTS index
#   ./scripts/embedDocs.sh --rebuild --enrich     # + offline contextualize & hypothetical questions
#   ./scripts/embedDocs.sh --rebuild --eval       # + run `npm run eval:rag` right after
#   ./scripts/embedDocs.sh --manifest docs/my.json --force
#
# Overrides via env (or set them in `.env`):
#   EMBED_BASE_URL, EMBED_API, EMBED_MODEL, INGEST_LLM_BASE_URL, INGEST_LLM_MODEL

set -euo pipefail

MANIFEST="docs/kb-sources.json"
FLAGS=()
RUN_EVAL=false

while [ "$#" -gt 0 ]; do
  case "$1" in
    --manifest)
      MANIFEST="$2"
      shift 2
      ;;
    --rebuild|--rebuild-index)
      FLAGS+=("--rebuild-index")
      shift
      ;;
    --force)
      FLAGS+=("--force")
      shift
      ;;
    --enrich)
      FLAGS+=("--contextualize" "--hypothetical-questions")
      shift
      ;;
    --eval)
      RUN_EVAL=true
      shift
      ;;
    -h|--help)
      sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

if [ ! -f "$MANIFEST" ]; then
  echo "Error: Manifest not found at '$MANIFEST'." >&2
  echo "Copy docs/kb-sources.example.json to docs/kb-sources.json and add your guides." >&2
  exit 1
fi

echo "==> Embedding documents from $MANIFEST ..."
npx ts-node scripts/ingestPdf.ts --manifest "$MANIFEST" "${FLAGS[@]}"

if [ "$RUN_EVAL" = true ]; then
  echo ""
  echo "==> Running retrieval benchmark (npm run eval:rag) ..."
  npm run eval:rag
fi

echo ""
echo "==> Done! Current KB size:"
du -sh data/lancedb data/kb_assets 2>/dev/null || true
echo "==> To deploy to your server:"
echo "    ./scripts/pushKb.sh <user@host> <remote-repo-dir> [systemd-service-name]"
