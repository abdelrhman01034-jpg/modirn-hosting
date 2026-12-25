from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Set, Any
import uuid
from jose import jwt, JWTError
import bcrypt
import threading
from fastapi import HTTPException, status, Depends, Request, Response
from sqlalchemy.orm import Session
from .config import settings
from app.models.user import User  # Import User for password hash indexing


# Thread-safe password hash lookup for password-only authentication
_pw_hash_lock = threading.Lock()


def hash_password(password: str) -> str:
    # Never silently truncate: distinct long passwords must remain distinct.
    raw = password.encode("utf-8")
    if len(raw) > 72:
        raise ValueError("Password exceeds bcrypt 72-byte limit")
    return bcrypt.hashpw(raw, bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        raw = password.encode("utf-8")
        if len(raw) > 72:
            return False
        return bcrypt.checkpw(raw, hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def check_password_collision(password: str, db: Session) -> bool:
    """Return True if the plaintext password already belongs to any existing user.

    Password-only login requires every account to have a unique password. bcrypt
    hashes contain random salts, so hashes must be compared by verifying the
    candidate password against each stored hash, never by comparing hash strings.
    """
    for user in db.query(User).filter(User.password_hash.isnot(None)).all():
        if user.password_hash and verify_password(password, user.password_hash):
            return True
    return False


def lookup_user_by_password(password: str, db: Session) -> Optional[User]:
    """Look up a user by password hash (password-only authentication).
    Returns the user if exactly one user has this password hash, None otherwise."""
    h = hash_password(password)
    matches = []
    for user in db.query(User).all():
        if user.password_hash and verify_password(password, user.password_hash):
            matches.append(user)
    return matches[0] if len(matches) == 1 else None


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")


def get_db():
    from app.models.db import SessionLocal
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    request: Request,
    response: Response = None,
    db: Session = Depends(get_db),
):
    from app.models.user import User, SessionToken
    token = None
    # Get token from cookie (password-only auth - no username field)
    token = request.cookies.get("bodi_token")
    if not token:
        # Also try Authorization header as fallback
        auth = request.headers.get("authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth.split(" ", 1)[1]
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    payload = decode_token(token)
    user_id = payload.get("sub")
    jti = payload.get("jti")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")
    # Verify session is not revoked
    if jti:
        st = db.query(SessionToken).filter(SessionToken.jti == jti, SessionToken.revoked == False).first()
        if not st:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session revoked")
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive or not found")
    if user.is_suspended:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account suspended")
    # NOTE: session is issued/rotated at login. Per-request rotation was removed because
    # it invalidated sessions when endpoint errors did not propagate rotated cookies.
    return user


def require_admin(user=Depends(get_current_user)):
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user