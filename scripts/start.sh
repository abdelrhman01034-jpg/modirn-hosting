#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
echo "[BODI] Starting BODI HOSTING..."
if [ ! -f backend/app/admin_config.py ]; then
  echo "[BODI] ERROR: create backend/app/admin_config.py from admin_config.example.py and set ADMIN_PASSWORD."
  exit 1
fi
if [ ! -d frontend/dist ]; then
  echo "[BODI] ERROR: frontend/dist is missing. Build the frontend before starting."
  exit 1
fi
cd backend
exec python3 -m uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1
