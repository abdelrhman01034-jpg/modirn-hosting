import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.core.security import get_db, hash_password, verify_password, create_access_token, lookup_user_by_password, check_password_collision, get_current_user
from app.models.user import User, SessionToken, AuditLog
from app.schemas.schemas import UserLogin, UserOut, TokenOut
from app.core.config import settings

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut)
def register(data: UserLogin, request: Request, response: Response, db: Session = Depends(get_db)):
    # Password-only registration: administrator creates account with unique password
    # Check for password collision
    if check_password_collision(data.password, db):
        raise HTTPException(status_code=400, detail="This password is already assigned to another user. Please use a unique password.")

    # Look up if a user with this password already exists
    existing = lookup_user_by_password(data.password, db)
    if existing:
        raise HTTPException(status_code=400, detail="A user with this password already exists. Use a different password.")

    # Create user with password-only authentication
    # Generate a default username based on the system (since we don't collect username/email)
    # The user will log in with password only
    password_hash = hash_password(data.password)

    # Since this is password-only, we need some identifier.
    # We'll use a generated handle based on a counter
    import string
    import random
    random.seed(hash(request.client.host) if request.client else 0)
    handle = "u" + ''.join(random.choices(string.ascii_lowercase + string.digits, k=8))

    # Make sure the handle is unique
    while db.query(User).filter(User.username == handle).first():
        handle = "u" + ''.join(random.choices(string.ascii_lowercase + string.digits, k=8))

    user = User(
        username=handle,  # Generated handle for internal identification
        email="",  # Not used for password-only auth
        password_hash=password_hash,
        # Public registration ALWAYS creates a normal user. Admin roles are
        # rejected/ignored here and can never be self-assigned.
        role="user",
        max_projects=settings.DEFAULT_MAX_PROJECTS,
        max_cpu_percent=settings.DEFAULT_MAX_CPU_PERCENT,
        max_ram_mb=settings.DEFAULT_MAX_RAM_MB,
        max_disk_mb=settings.DEFAULT_MAX_DISK_MB,
        duration_days=None,  # No subscription by default - admin will set it
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    db.add(AuditLog(user_id=user.id, action="auth.register", detail=f"user={user.username} password-only created"))
    db.commit()
    return _issue_token(user, request, response, db)


@router.post("/login", response_model=TokenOut)
def login(data: UserLogin, request: Request, response: Response, db: Session = Depends(get_db)):
    # Password-only authentication: look up user by password hash
    user = lookup_user_by_password(data.password, db)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid password - no account found with this credential")
    if user.is_suspended:
        raise HTTPException(status_code=403, detail="Account suspended")
    if not user.is_active:
        raise HTTPException(status_code=401, detail="Account disabled")
    db.add(AuditLog(user_id=user.id, action="auth.login", detail="login password-only"))
    db.commit()
    return _issue_token(user, request, response, db)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    # revoke token from cookie/header
    token = request.cookies.get("bodi_token")
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        token = auth.split(" ", 1)[1]
    if token:
        from app.core.security import decode_token
        try:
            payload = decode_token(token)
            jti = payload.get("jti")
            if jti:
                st = db.query(SessionToken).filter(SessionToken.jti == jti).first()
                if st:
                    st.revoked = True
                    db.commit()
        except Exception:
            pass
    response.delete_cookie("bodi_token")
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(user=Depends(get_current_user)):
    return user


def _issue_token(user: User, request: Request, response: Response, db: Session) -> TokenOut:
    jti = uuid.uuid4().hex
    token = create_access_token({"sub": str(user.id), "role": user.role, "jti": jti})
    st = SessionToken(
        user_id=user.id,
        jti=jti,
        user_agent=(request.headers.get("user-agent") or "")[:255],
        ip_address=request.client.host if request.client else None,
    )
    db.add(st)
    db.commit()

    # Cross-origin frontend (Vercel) -> backend needs SameSite=None + Secure so
    # the browser can send this HttpOnly cookie on API and WebSocket requests.
    is_secure = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    response.set_cookie(
        key="bodi_token",
        value=token,
        httponly=True,
        samesite="none" if is_secure else "lax",
        secure=is_secure,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    return TokenOut(access_token=token, user=user)
