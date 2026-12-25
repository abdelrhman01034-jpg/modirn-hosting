#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
STAMP=$(date +%Y%m%d_%H%M%S)
DEST="storage/backups/bodi_$STAMP"
mkdir -p "$DEST"
if [ -f backend/bodi.db ]; then
  cp backend/bodi.db "$DEST/bodi.db"
fi
if [ -d storage/projects ]; then
  cp -a storage/projects "$DEST/projects"
fi
if [ -d storage/uploads ]; then
  cp -a storage/uploads "$DEST/uploads"
fi
echo "[BODI] Backup written to $DEST"
