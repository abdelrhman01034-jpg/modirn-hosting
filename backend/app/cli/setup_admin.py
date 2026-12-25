"""First-time Super Admin setup CLI (no public HTTP endpoint).

Run from the repository root:
    python3 scripts/setup_admin.py
or inside a container:
    python -m app.cli.setup_admin

The script refuses to run once any admin exists, prompts for the password with
hidden input, validates its strength, and stores only a bcrypt hash.
"""
from __future__ import annotations

import argparse
import getpass
import sys


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description="Create the first BODI HOSTING Super Admin (first-time setup only)."
    )
    parser.add_argument("--username", default=None, help="Admin username (defaults to ADMIN_USERNAME / admin)")
    parser.add_argument("--email", default=None, help="Admin email (defaults to ADMIN_EMAIL)")
    parser.add_argument("--check", action="store_true", help="Only check whether a Super Admin exists")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Reset the existing Super Admin password only (never creates a new admin)",
    )
    args = parser.parse_args(argv)

    from app.core.admin_setup import (
        AdminAlreadyExistsError,
        AdminSetupError,
        WeakPasswordError,
        SuperAdminNotFoundError,
        create_first_super_admin,
        get_super_admin,
        reset_super_admin_password,
        validate_admin_identity,
        validate_admin_password,
    )
    from app.core.config import settings
    from app.models.db import Base, SessionLocal, engine
    import app.models  # noqa: F401  (register all tables)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if args.check:
            existing = get_super_admin(db)
            if existing:
                print(f"[BODI] Super Admin exists: {existing.username}")
                return 0
            print("[BODI] No Super Admin exists. Run: python3 scripts/setup_admin.py")
            return 1

        if args.reset:
            existing = get_super_admin(db)
            if existing is None:
                print("[BODI] No Super Admin exists. Run first-time setup: python3 scripts/setup_admin.py")
                return 1
            username = existing.username
            email = existing.email or ""
            print("BODI HOSTING - Reset existing Super Admin password")
            print(f"Account:  username={username} id={existing.id} role={existing.role}")
            print(f"Database: {settings.DATABASE_URL.split('@')[-1]}")
            print("Only this Super Admin password will change; no new account is created.")
            print("Password rules: at least 12 characters, letters + numbers, plus a symbol or mixed case.")
            print("Input is hidden. Nothing is stored in .env or source code.\n")

            while True:
                try:
                    password = getpass.getpass("New Super Admin password: ")
                    confirm = getpass.getpass("Confirm password: ")
                except (EOFError, KeyboardInterrupt):
                    print("\n[BODI] Cancelled. No account was changed.")
                    return 130
                if password != confirm:
                    print("[BODI] Passwords do not match. Try again.")
                    continue
                try:
                    validate_admin_password(password, username=username, email=email)
                except WeakPasswordError as exc:
                    print(f"[BODI] Weak password: {exc}")
                    continue
                break

            admin = reset_super_admin_password(db, password)
            print(f"\n[BODI] Password updated for existing Super Admin: username={admin.username} id={admin.id} role={admin.role}")
            print("[BODI] Stored as a bcrypt hash. Previous admin sessions were revoked.")
            print("[BODI] Sign in at /login using the new password only.")
            return 0

        existing = get_super_admin(db)
        if existing:
            print(f"[BODI] A Super Admin already exists: {existing.username}")
            print("[BODI] First-time setup is locked. No users or passwords were changed.")
            print("[BODI] To change its password: python3 scripts/setup_admin.py --reset")
            return 2

        username = (args.username if args.username is not None else settings.ADMIN_USERNAME).strip()
        email = (args.email if args.email is not None else settings.ADMIN_EMAIL).strip().lower()
        validate_admin_identity(username, email)

        print("BODI HOSTING - First Super Admin setup")
        print(f"Username (internal): {username}")
        print(f"Email (internal):    {email}")
        print(f"Database:            {settings.DATABASE_URL.split('@')[-1]}")
        print("Password rules: at least 12 characters, letters + numbers, plus a symbol or mixed case.")
        print("Input is hidden. Nothing is stored in .env or source code.\n")

        while True:
            try:
                password = getpass.getpass("New Super Admin password: ")
                confirm = getpass.getpass("Confirm password: ")
            except (EOFError, KeyboardInterrupt):
                print("\n[BODI] Cancelled. No account was created.")
                return 130
            if password != confirm:
                print("[BODI] Passwords do not match. Try again.")
                continue
            try:
                validate_admin_password(password, username=username, email=email)
            except WeakPasswordError as exc:
                print(f"[BODI] Weak password: {exc}")
                continue
            break

        admin = create_first_super_admin(db, password, username=username, email=email)
        print(f"\n[BODI] Super Admin created: username={admin.username} id={admin.id} role={admin.role}")
        print("[BODI] Password stored as a bcrypt hash. Sign in at /login using the password only.")
        print("[BODI] Admin panel: /admin (permissions enforced server-side).")
        return 0
    except AdminAlreadyExistsError as exc:
        print(f"[BODI] {exc}")
        return 2
    except SuperAdminNotFoundError as exc:
        print(f"[BODI] {exc}")
        return 1
    except AdminSetupError as exc:
        print(f"[BODI] Setup error: {exc}")
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
