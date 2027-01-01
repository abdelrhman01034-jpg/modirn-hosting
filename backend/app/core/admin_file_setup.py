"""Provision the first administrator from environment variables or a private config file."""
from __future__ import annotations

import os

from app.core.admin_setup import (
    AdminAlreadyExistsError,
    AdminSetupError,
    create_first_super_admin,
    get_super_admin,
)
from app.models.db import SessionLocal
from app.core.config import settings


def provision_admin_from_file() -> None:
    # Environment variables are preferred on managed hosting. Never commit the
    # actual password to the repository or bake it into the container image.
    password = os.environ.get("ADMIN_PASSWORD", "").strip()
    username = os.environ.get("ADMIN_USERNAME", settings.ADMIN_USERNAME).strip()
    email = os.environ.get("ADMIN_EMAIL", settings.ADMIN_EMAIL).strip()

    if not password:
        try:
            from app.admin_config import ADMIN_PASSWORD, ADMIN_USERNAME, ADMIN_EMAIL
            password = ADMIN_PASSWORD
            username = ADMIN_USERNAME
            email = ADMIN_EMAIL
        except Exception as exc:
            raise RuntimeError(
                "Admin configuration is missing. Set ADMIN_PASSWORD, ADMIN_USERNAME "
                "and ADMIN_EMAIL in the hosting environment. Do not put secrets in Git."
            ) from exc

    db = SessionLocal()
    try:
        existing = get_super_admin(db)
        if existing:
            print(f"[BODI] Admin already configured (account id={existing.id}); config password was not applied.")
            return
        if not isinstance(password, str) or not password.strip():
            raise RuntimeError("ADMIN_PASSWORD is empty. Set a strong unique password in the hosting environment.")
        try:
            admin = create_first_super_admin(
                db,
                password,
                username=username,
                email=email,
            )
            print(f"[BODI] First admin created successfully (account id={admin.id}); password stored as bcrypt hash.")
        except AdminAlreadyExistsError:
            print("[BODI] Admin already exists; no account changed.")
        except AdminSetupError as exc:
            raise RuntimeError(f"First-admin setup failed: {exc}") from exc
    finally:
        db.close()
