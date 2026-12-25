"""Secure first-time Super Admin provisioning.

The first Super Admin is created only when no admin account exists, using the
offline CLI in ``scripts/setup_admin.py``. There is deliberately no public HTTP
endpoint for admin bootstrapping.

Super Admin = ``role="admin"`` with full platform quotas. Agent permissions are
always enforced server-side by ``require_admin``.
"""
from __future__ import annotations

import re
from typing import Optional

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.models.user import AuditLog, SessionToken, User

MIN_ADMIN_PASSWORD_LENGTH = 12
BCRYPT_MAX_PASSWORD_BYTES = 72

SUPER_ADMIN_LIMITS = {
    "max_projects": 999,
    "max_cpu_percent": 100,
    "max_ram_mb": 8192,
    "max_disk_mb": 102400,
}

_USERNAME_RE = re.compile(r"^[A-Za-z0-9_.-]{3,50}$")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

_COMMON_WEAK_PASSWORDS = {
    "password1234", "password12345", "admin1234567", "admin12345678",
    "qwerty123456", "123456789012", "1234567890123", "letmein12345",
    "welcome12345", "changeme12345", "bodi hosting1",
}


class AdminSetupError(Exception):
    """Base error for first-admin provisioning."""


class AdminAlreadyExistsError(AdminSetupError):
    """Raised when a Super Admin already exists; setup must never modify it."""


class WeakPasswordError(AdminSetupError):
    """Raised when a chosen password does not meet the admin policy."""


class SuperAdminNotFoundError(AdminSetupError):
    """Raised when password reset is requested but no Super Admin exists."""


def get_super_admin(db: Session) -> Optional[User]:
    """Return the existing Super Admin, if any."""
    return db.query(User).filter(User.role == "admin").order_by(User.id.asc()).first()


def any_super_admin_exists(db: Session) -> bool:
    return get_super_admin(db) is not None


def validate_admin_identity(username: str, email: str) -> None:
    if not _USERNAME_RE.match(username or ""):
        raise AdminSetupError(
            "Admin username must be 3-50 characters using letters, numbers, '_', '-' or '.'."
        )
    if not _EMAIL_RE.match(email or "") or len(email) > 255:
        raise AdminSetupError("Admin email address is not valid.")


def validate_admin_password(password: str, *, username: str = "", email: str = "") -> None:
    """Enforce a strong, bcrypt-compatible password policy."""
    if not isinstance(password, str) or len(password) < MIN_ADMIN_PASSWORD_LENGTH:
        raise WeakPasswordError(
            f"Password must be at least {MIN_ADMIN_PASSWORD_LENGTH} characters long."
        )
    if len(password.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
        raise WeakPasswordError(
            f"Password is too long: use at most {BCRYPT_MAX_PASSWORD_BYTES} bytes (UTF-8)."
        )
    if password != password.strip():
        raise WeakPasswordError("Password must not start or end with spaces.")
    if not any(ch.isalpha() for ch in password) or not any(ch.isdigit() for ch in password):
        raise WeakPasswordError("Password must contain at least one letter and one number.")
    has_symbol = any(not ch.isalnum() for ch in password)
    has_mixed_case = any(ch.islower() for ch in password) and any(ch.isupper() for ch in password)
    if not (has_symbol or has_mixed_case):
        raise WeakPasswordError(
            "Password must also include a symbol or use both uppercase and lowercase letters."
        )
    if len(set(password)) < 5:
        raise WeakPasswordError("Password is too repetitive; use more distinct characters.")
    lowered = password.lower()
    if lowered in _COMMON_WEAK_PASSWORDS:
        raise WeakPasswordError("This password is too common; choose a unique passphrase.")
    username_l = (username or "").strip().lower()
    if len(username_l) >= 3 and username_l in lowered:
        raise WeakPasswordError("Password must not contain the admin username.")
    if email:
        local_part = email.split("@", 1)[0].strip().lower()
        if len(local_part) >= 4 and local_part != username_l and local_part in lowered:
            raise WeakPasswordError("Password must not contain the admin email name.")


def create_first_super_admin(
    db: Session,
    password: str,
    *,
    username: Optional[str] = None,
    email: Optional[str] = None,
) -> User:
    """Create the one-and-only first Super Admin.

    Refuses to do anything when an admin already exists, so existing users and
    credentials are never modified. The password is stored only as a bcrypt hash.
    """
    if any_super_admin_exists(db):
        existing = get_super_admin(db)
        raise AdminAlreadyExistsError(
            f"A Super Admin already exists ({existing.username if existing else 'admin'}). "
            "First-time setup is locked and no accounts were changed."
        )

    username = (username if username is not None else settings.ADMIN_USERNAME).strip()
    email = (email if email is not None else settings.ADMIN_EMAIL).strip().lower()

    validate_admin_identity(username, email)
    validate_admin_password(password, username=username, email=email)

    # Password-only login requires every account password to be unique.
    for existing_user in db.query(User).filter(User.password_hash.isnot(None)).all():
        if existing_user.password_hash and verify_password(password, existing_user.password_hash):
            raise WeakPasswordError(
                "This password is already assigned to another account. "
                "Password-only login requires a unique password."
            )

    conflict = (
        db.query(User)
        .filter(
            or_(
                User.username == username,
                and_(User.email == email, User.email != ""),
            )
        )
        .first()
    )
    if conflict:
        raise AdminSetupError(
            f"Username or email is already used by existing account '{conflict.username}'. "
            "Choose another --username/--email; existing accounts were not modified."
        )

    password_hash = hash_password(password)
    admin = User(
        username=username,
        email=email,
        password_hash=password_hash,
        role="admin",
        is_active=True,
        is_suspended=False,
        duration_days=None,
        **SUPER_ADMIN_LIMITS,
    )
    try:
        db.add(admin)
        db.flush()
        db.add(
            AuditLog(
                user_id=admin.id,
                action="admin.bootstrap",
                detail="first Super Admin created via secure setup CLI",
            )
        )
        db.commit()
        db.refresh(admin)
        return admin
    except Exception:
        db.rollback()
        raise


def reset_super_admin_password(db: Session, password: str) -> User:
    """Change the password of the existing Super Admin only.

    - Refuses if no Super Admin exists (use first-time setup instead).
    - Never creates an account and never modifies other users, projects or
      subscriptions.
    - Stores only a bcrypt hash, rejects weak/reused passwords, revokes the
      admin's existing sessions, and writes an audit log entry.
    """
    admin = get_super_admin(db)
    if admin is None:
        raise SuperAdminNotFoundError(
            "No Super Admin exists. Run first-time setup instead: python3 scripts/setup_admin.py"
        )

    validate_admin_password(password, username=admin.username, email=admin.email or "")

    # Password-only login requires every account to keep a unique password.
    for other in (
        db.query(User)
        .filter(User.password_hash.isnot(None), User.id != admin.id)
        .all()
    ):
        if other.password_hash and verify_password(password, other.password_hash):
            raise WeakPasswordError(
                "This password is already assigned to another account. "
                "Password-only login requires a unique password."
            )

    admin.password_hash = hash_password(password)
    db.query(SessionToken).filter(
        SessionToken.user_id == admin.id,
        SessionToken.revoked.is_(False),
    ).update({SessionToken.revoked: True}, synchronize_session=False)
    db.add(
        AuditLog(
            user_id=admin.id,
            action="admin.password_reset",
            detail="existing Super Admin password reset via secure CLI",
        )
    )
    try:
        db.commit()
        db.refresh(admin)
        return admin
    except Exception:
        db.rollback()
        raise
