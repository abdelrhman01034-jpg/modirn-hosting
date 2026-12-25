"""Provision the first administrator from the private app/admin_config.py file."""
from __future__ import annotations

from app.core.admin_setup import (
    AdminAlreadyExistsError,
    AdminSetupError,
    create_first_super_admin,
    get_super_admin,
)
from app.models.db import SessionLocal

PLACEHOLDER = "CHANGE_THIS_TO_A_UNIQUE_STRONG_PASSWORD"


def provision_admin_from_file() -> None:
    try:
        from app.admin_config import ADMIN_PASSWORD, ADMIN_USERNAME, ADMIN_EMAIL
    except Exception as exc:
        raise RuntimeError(
            "Admin configuration is missing. Create backend/app/admin_config.py from "
            "admin_config.example.py and set ADMIN_PASSWORD before starting BODI."
        ) from exc

    db = SessionLocal()
    try:
        existing = get_super_admin(db)
        if existing:
            print(f"[BODI] Admin already configured (account id={existing.id}); config password was not applied.")
            return
        if not isinstance(ADMIN_PASSWORD, str) or not ADMIN_PASSWORD.strip() or ADMIN_PASSWORD == PLACEHOLDER:
            raise RuntimeError(
                "Admin password is still the placeholder. Set a unique strong "
                "ADMIN_PASSWORD in backend/app/admin_config.py before startup."
            )
        try:
            admin = create_first_super_admin(
                db,
                ADMIN_PASSWORD,
                username=ADMIN_USERNAME,
                email=ADMIN_EMAIL,
            )
            print(f"[BODI] First admin created successfully (account id={admin.id}). Password stored as bcrypt hash.")
        except AdminAlreadyExistsError:
            print("[BODI] Admin already exists; no account changed.")
        except AdminSetupError as exc:
            raise RuntimeError(f"First-admin setup failed: {exc}") from exc
    finally:
        db.close()
