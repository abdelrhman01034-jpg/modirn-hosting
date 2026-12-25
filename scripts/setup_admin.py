#!/usr/bin/env python3
"""Termux / local wrapper for the first-time Super Admin setup CLI.

Usage:
    python3 scripts/setup_admin.py            # secure hidden-password first-time setup
    python3 scripts/setup_admin.py --reset    # change only the existing Super Admin password
    python3 scripts/setup_admin.py --check    # check whether an admin exists

Inside Docker:
    docker compose exec bodi python -m app.cli.setup_admin
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from app.cli.setup_admin import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
