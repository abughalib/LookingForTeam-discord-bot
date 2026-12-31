#!/usr/bin/env bash
# Safely push a pre-built LanceDB directory from your MacBook/workstation to the
# production Linux server using rsync -> staging -> backup swap -> optional restart.
#
# Usage:
#   ./scripts/pushKb.sh <user@host> <remote-repo-dir> [service-name]
#
# Example:
#   ./scripts/pushKb.sh teambot@mrbsdemo-ol10 ~/LookingForTeam-discord-bot lookingforteam

set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <user@host> <remote-repo-dir> [systemd-service-name]" >&2
  exit 1
fi

REMOTE_HOST="$1"
REMOTE_DIR="$2"
SERVICE_NAME="${3:-}"
LOCAL_DB="./data/lancedb/"

if [ ! -d "$LOCAL_DB" ]; then
  echo "Error: $LOCAL_DB does not exist. Run scripts/ingestPdf.ts first." >&2
  exit 1
fi

echo "==> Ensuring remote data directory exists on ${REMOTE_HOST} ..."
ssh "$REMOTE_HOST" "mkdir -p '${REMOTE_DIR}/data'"

echo "==> Syncing LanceDB to ${REMOTE_HOST}:${REMOTE_DIR}/data/lancedb_staging/ ..."
rsync -avz --delete "$LOCAL_DB" "${REMOTE_HOST}:${REMOTE_DIR}/data/lancedb_staging/"

if [ -d "./data/kb_assets" ]; then
  echo "==> Syncing KB image assets to ${REMOTE_HOST}:${REMOTE_DIR}/data/kb_assets/ ..."
  rsync -avz --delete "./data/kb_assets/" "${REMOTE_HOST}:${REMOTE_DIR}/data/kb_assets/"
fi

echo "==> Swapping staging directory into live data/lancedb/ (keeping data/lancedb.prev backup) ..."
if [ -n "$SERVICE_NAME" ]; then
  ssh "$REMOTE_HOST" "
    set -euo pipefail
    sudo systemctl stop '${SERVICE_NAME}' || true
    rm -rf '${REMOTE_DIR}/data/lancedb.prev'
    if [ -d '${REMOTE_DIR}/data/lancedb' ]; then
      mv '${REMOTE_DIR}/data/lancedb' '${REMOTE_DIR}/data/lancedb.prev'
    fi
    mv '${REMOTE_DIR}/data/lancedb_staging' '${REMOTE_DIR}/data/lancedb'
    sudo systemctl start '${SERVICE_NAME}'
    sudo systemctl status '${SERVICE_NAME}' --no-pager -n 5
  "
else
  ssh "$REMOTE_HOST" "
    set -euo pipefail
    rm -rf '${REMOTE_DIR}/data/lancedb.prev'
    if [ -d '${REMOTE_DIR}/data/lancedb' ]; then
      mv '${REMOTE_DIR}/data/lancedb' '${REMOTE_DIR}/data/lancedb.prev'
    fi
    mv '${REMOTE_DIR}/data/lancedb_staging' '${REMOTE_DIR}/data/lancedb'
  "
  echo "Done! Restart your bot process if it was already running."
fi

echo "==> Knowledge base deployed successfully. Rollback available at data/lancedb.prev"
