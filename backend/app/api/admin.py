import os, shutil
from datetime import datetime, timedelta, timezone
try:
    import psutil
except ImportError:
    psutil = None
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Body
from sqlalchemy.orm import Session
from app.core.security import get_db, require_admin, hash_password
from app.core.config import settings
from app.models.user import User, AuditLog
from app.models.project import Project, ActivityLog
from app.schemas.schemas import UserOut, AdminUserOut, AdminUserUpdate, AdminCreateUser, ProjectOut
from app.runtime.manager import stop_project, project_status, project_dir, RUNTIMES
from app.services.project_service import user_storage_used_mb
from app.core.security import hash_password, check_password_collision, verify_password

router = APIRouter(prefix="/api/admin", tags=["admin"])


# --- System Metrics ---

def _resource_stats():
    """Best-effort CPU / RAM / disk metrics with graceful fallbacks."""
    cpu = 0.0
    ram_used = ram_total = 0
    disk_used = disk_total = 0.0
    if psutil is not None:
        try:
            cpu = psutil.cpu_percent(interval=0.1)
            mem = psutil.virtual_memory()
            ram_used = mem.used // (1024 * 1024)
            ram_total = mem.total // (1024 * 1024)
        except Exception:
            pass
        try:
            du = psutil.disk_usage(str(settings.STORAGE_ROOT))
            disk_used = round(du.used / (1024 ** 3), 1)
            disk_total = round(du.total / (1024 ** 3), 1)
        except Exception:
            pass
    if not ram_total:
        try:
            info = {}
            with open("/proc/meminfo", "r") as fh:
                for line in fh:
                    k, v = line.split(":", 1)
                    info[k] = int(v.strip().split()[0])
            ram_total = info.get("MemTotal", 0) // 1024
            ram_used = max(info.get("MemTotal", 0) - info.get("MemAvailable", 0), 0) // 1024
        except Exception:
            pass
    if not cpu:
        try:
            cpu = min(100.0, round(os.getloadavg()[0] / (os.cpu_count() or 1) * 100, 1))
        except Exception:
            pass
    if not disk_total:
        try:
            du = shutil.disk_usage(str(settings.STORAGE_ROOT))
            disk_used = round(du.used / (1024 ** 3), 1)
            disk_total = round(du.total / (1024 ** 3), 1)
        except Exception:
            pass
    return {
        "cpu_percent": round(float(cpu), 1),
        "ram_used_mb": int(ram_used),
        "ram_total_mb": int(ram_total),
        "ram_percent": round(ram_used / ram_total * 100, 1) if ram_total else 0,
        "disk_used_gb": disk_used,
        "disk_total_gb": disk_total,
        "disk_percent": round(disk_used / disk_total * 100, 1) if disk_total else 0,
    }


def _admin_user_payload(u: User, db: Session) -> dict:
    used_mb = user_storage_used_mb(db, u.id)
    limit_mb = int(getattr(u, "max_disk_mb", 0) or 0)
    return {
        "id": u.id,
        "username": u.username,
        "role": u.role,
        "is_active": u.is_active,
        "is_suspended": u.is_suspended,
        "max_projects": u.max_projects,
        "max_cpu_percent": u.max_cpu_percent,
        "max_ram_mb": u.max_ram_mb,
        "max_disk_mb": limit_mb,
        "storage_limit_gb": round(limit_mb / 1024, 3),
        "storage_used_mb": used_mb,
        "storage_used_gb": round(used_mb / 1024, 3),
        "duration_days": u.duration_days,
        "created_at": u.created_at,
    }


def _system_metrics():
    if psutil is not None:
        try:
            cpu = psutil.cpu_percent(interval=0.2)
            mem = psutil.virtual_memory()
            return {"cpu_percent": cpu, "ram_mb": mem.total // (1024 * 1024)}
        except Exception:
            pass
    return {"cpu_percent": 0, "ram_mb": 0}


@router.get("/system-metrics", response_model=dict)
def system_metrics(admin=Depends(require_admin)):
    return _system_metrics()


# --- Admin Stats ---

@router.get("/stats", response_model=dict)
def admin_stats(db: Session = Depends(get_db), admin=Depends(require_admin)):
    from sqlalchemy import inspect
    from app.models.db import engine
    inspector = inspect(engine)
    cols = inspector.get_columns("users")
    created_at_col = next((c for c in cols if c["name"] == "created_at"), None)
    tz_aware = created_at_col is not None and "timezone" in str(created_at_col.get("default", ""))
    now = datetime.now(timezone.utc) if tz_aware else datetime.utcnow()
    users = db.query(User).all()
    users_with_exp = []
    for u in users:
        if u.duration_days is None:
            exp = {'expires_at': None, 'remaining_days': None, 'is_expired': False, 'days_since_creation': None}
        else:
            created = u.created_at or now
            if tz_aware and (hasattr(created, "tzinfo") and created.tzinfo is None):
                created = created.replace(tzinfo=timezone.utc)
            elif not tz_aware and hasattr(created, "tzinfo") and created.tzinfo is not None:
                created = created.replace(tzinfo=None)
            expires_at = created + timedelta(days=u.duration_days)
            remaining = max((expires_at - now).days, 0)
            days_since = max((now - created).days, 0)
            exp = {"expires_at": expires_at, "remaining_days": remaining, "is_expired": remaining < 0, "days_since_creation": days_since}
        project_count = db.query(Project).filter(Project.owner_id == u.id).count()
        running_projects = db.query(Project).filter(Project.owner_id == u.id, Project.status == "running").count()
        users_with_exp.append({
            "id": u.id, "username": u.username, "role": u.role,
            "is_active": u.is_active, "is_suspended": u.is_suspended,
            "max_projects": u.max_projects, "duration_days": u.duration_days,
            "created_at": str(u.created_at) if u.created_at else None,
            "expires_at": exp["expires_at"], "remaining_days": exp["remaining_days"],
            "is_expired": exp["is_expired"], "days_since_creation": exp["days_since_creation"],
            "used_projects": project_count, "active_projects": running_projects,
        })
    return {
        "users": db.query(User).count(), "projects": db.query(Project).count(),
        "running_projects": db.query(Project).filter(Project.status == "running").count(),
        "runtime_mode": settings.RUNTIME_MODE, "app_env": settings.APP_ENV,
        "user_expirations": users_with_exp,
        **_resource_stats(),
    }


# --- User Management ---

@router.get("/users", response_model=List[AdminUserOut])
def list_users(db: Session = Depends(get_db), admin=Depends(require_admin)):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [_admin_user_payload(u, db) for u in users]


@router.get("/users/detail", response_model=List[dict])
def list_users_detail(db: Session = Depends(get_db), admin=Depends(require_admin)):
    users_with_exp = []
    now = datetime.now(timezone.utc)
    users = db.query(User).order_by(User.created_at.desc()).all()
    for u in users:
        if u.duration_days is None:
            exp = {"expires_at": None, "remaining_days": None, "is_expired": False, "days_since_creation": None}
        else:
            created = u.created_at or now
            if getattr(created, "tzinfo", None) is None:
                created = created.replace(tzinfo=timezone.utc)
            expires_at = created + timedelta(days=u.duration_days)
            remaining = (expires_at - now).days
            days_since = (now - created).days
            exp = {"expires_at": expires_at, "remaining_days": remaining, "is_expired": remaining < 0, "days_since_creation": days_since}
        project_count = db.query(Project).filter(Project.owner_id == u.id).count()
        running_projects = db.query(Project).filter(Project.owner_id == u.id, Project.status == "running").count()
        used_mb = user_storage_used_mb(db, u.id)
        limit_mb = int(getattr(u, "max_disk_mb", 0) or 0)
        users_with_exp.append({
            "id": u.id, "username": u.username, "email": u.email, "role": u.role,
            "is_active": u.is_active, "is_suspended": u.is_suspended,
            "max_projects": u.max_projects, "duration_days": u.duration_days,
            "max_disk_mb": limit_mb,
            "storage_limit_gb": round(limit_mb / 1024, 3),
            "storage_used_mb": used_mb,
            "storage_used_gb": round(used_mb / 1024, 3),
            "created_at": str(u.created_at) if u.created_at else None,
            "expires_at": exp["expires_at"], "remaining_days": exp["remaining_days"],
            "is_expired": exp["is_expired"], "days_since_creation": exp["days_since_creation"],
            "used_projects": project_count, "active_projects": running_projects,
        })
    return users_with_exp


@router.get("/users/{user_id}/deletion-details", response_model=dict)
def user_deletion_details(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    from app.services.project_service import get_projects_affected
    projects_affected = db.query(Project).filter(Project.owner_id == user_id).count()
    user = db.query(User).filter(User.id == user_id).first()
    is_expired = user is not None and user.duration_days is not None and \
        (user.created_at or datetime.now(timezone.utc)) + timedelta(days=user.duration_days) < datetime.now(timezone.utc)
    return {"user_id": user_id, "username": user.username if user else "unknown", "projects_affected": projects_affected, "is_expired": is_expired}


def _generate_user_handle(db: Session) -> str:
    # internal unique handle (not shown/required for login)
    base = int(datetime.now(timezone.utc).timestamp())
    for i in range(1000):
        candidate = f"u{base + i}"
        if not db.query(User).filter(User.username == candidate).first():
            return candidate
    import secrets
    while True:
        candidate = f"u{secrets.token_hex(4)}"
        if not db.query(User).filter(User.username == candidate).first():
            return candidate


@router.post("/users", response_model=AdminUserOut)
def create_user(data: AdminCreateUser, db: Session = Depends(get_db), admin=Depends(require_admin)):
    password = (data.password or "").strip()
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    # enforce unique password (password-only login requires uniqueness)
    if check_password_collision(password, db):
        raise HTTPException(status_code=400, detail="This password is already assigned to another user. Please use a unique password.")
    username = _generate_user_handle(db)
    storage_mb = int(round(float(data.storage_limit_gb) * 1024))
    if storage_mb < 1:
        raise HTTPException(status_code=400, detail="Storage limit must be at least 0.1 GB")
    u = User(
        username=username,
        email=None,
        password_hash=hash_password(password),
        role="user",
        max_projects=int(data.max_projects),
        max_cpu_percent=int(settings.DEFAULT_MAX_CPU_PERCENT),
        max_ram_mb=int(settings.DEFAULT_MAX_RAM_MB),
        max_disk_mb=storage_mb,
        is_active=True,
        is_suspended=False,
        duration_days=int(data.duration_days),
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    db.add(AuditLog(user_id=admin.id, action="admin.user.create", detail=f"created user id={u.id} (password-only)"))
    db.commit()
    return _admin_user_payload(u, db)


@router.patch("/users/{user_id}", response_model=AdminUserOut)
def update_user(user_id: int, data: AdminUserUpdate, db: Session = Depends(get_db), admin=Depends(require_admin)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    payload = data.dict(exclude_unset=True)

    if "password" in payload and payload["password"]:
        new_pw = str(payload["password"]).strip()
        if len(new_pw) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
        # allow keeping same password for same user, but block collisions with others
        for other in db.query(User).filter(User.id != u.id).all():
            if other.password_hash and verify_password(new_pw, other.password_hash):
                raise HTTPException(status_code=400, detail="This password is already assigned to another user. Please use a unique password.")
        u.password_hash = hash_password(new_pw)

    if "is_suspended" in payload:
        u.is_suspended = bool(payload["is_suspended"])
    if "is_active" in payload:
        u.is_active = bool(payload["is_active"])
    if "role" in payload and payload["role"] in ("user", "admin"):
        # prevent demoting the last admin
        if u.role == "admin" and payload["role"] != "admin":
            admin_count = db.query(User).filter(User.role == "admin", User.is_active == True).count()
            if admin_count <= 1:
                raise HTTPException(status_code=400, detail="Cannot demote the last active admin")
        u.role = payload["role"]

    if "storage_limit_gb" in payload and payload["storage_limit_gb"] is not None:
        try:
            storage_mb = int(round(float(payload["storage_limit_gb"]) * 1024))
            if storage_mb < 1:
                raise HTTPException(status_code=400, detail="Storage limit must be at least 0.1 GB")
            u.max_disk_mb = storage_mb
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Invalid storage limit")

    for field in ("max_projects", "max_cpu_percent", "max_ram_mb", "max_disk_mb", "duration_days"):
        if field in payload and payload[field] is not None:
            try:
                setattr(u, field, int(payload[field]))
            except (TypeError, ValueError):
                pass

    db.add(u)
    db.commit()
    db.refresh(u)
    db.add(AuditLog(user_id=admin.id, action="admin.user.update", detail=f"updated user id={u.id}"))
    db.commit()
    return _admin_user_payload(u, db)


@router.post("/users/{user_id}/suspend")
def suspend_user(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.is_suspended = True
    db.commit()
    db.add(AuditLog(user_id=admin.id, action="admin.user.suspend", detail=f"suspended user {u.id}"))
    db.commit()
    return {"ok": True}


@router.post("/users/{user_id}/activate")
def activate_user(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.is_suspended = False
    u.is_active = True
    db.commit()
    db.add(AuditLog(user_id=admin.id, action="admin.user.activate", detail=f"activated user {u.id}"))
    db.commit()
    return {"ok": True}


def _delete_user_fully(db: Session, admin: User, user_id: int):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    if u.id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    if u.role == "admin":
        admin_count = db.query(User).filter(User.role == "admin").count()
        if admin_count <= 1:
            raise HTTPException(status_code=400, detail="Cannot delete the last admin")
    # stop and remove projects
    projects = db.query(Project).filter(Project.owner_id == u.id).all()
    for p in projects:
        try:
            stop_project(p.id)
        except Exception:
            pass
        pdir = project_dir(p.id)
        if pdir.exists():
            shutil.rmtree(pdir, ignore_errors=True)
        lp = Path(settings.LOGS_ROOT) / f"project_{p.id}.log"
        try:
            if lp.exists():
                lp.unlink()
        except Exception:
            pass
        db.delete(p)
    # remove sessions/tokens
    from app.models.user import SessionToken
    db.query(SessionToken).filter(SessionToken.user_id == u.id).delete(synchronize_session=False)
    username = u.username
    db.delete(u)
    db.commit()
    db.add(AuditLog(user_id=admin.id, action="admin.user.delete", detail=f"deleted user {user_id} ({username}) and {len(projects)} project(s)"))
    db.commit()
    return {"ok": True, "deleted_user_id": user_id, "projects_deleted": len(projects)}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    return _delete_user_fully(db, admin, user_id)


@router.delete("/users/{user_id}/permanent")
def delete_user_permanent(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    return _delete_user_fully(db, admin, user_id)


@router.get("/users/{user_id}/projects", response_model=List[ProjectOut])
def list_user_projects(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    return db.query(Project).filter(Project.owner_id == user_id).order_by(Project.created_at.desc()).all()


# --- Project Management ---

@router.get("/projects", response_model=List[ProjectOut])
def all_projects(db: Session = Depends(get_db), admin=Depends(require_admin)):
    return db.query(Project).all()


@router.delete("/projects/{project_id}")
def admin_delete_project(project_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    stop_project(p.id)
    p.status = "deleted"
    db.add(AuditLog(user_id=admin.id, action="admin.project.delete", detail=f"deleted project {p.id}"))
    db.commit()
    return {"ok": True}


@router.post("/projects/{project_id}/stop")
def admin_stop_project(project_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    from app.runtime.manager import stop_project
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    stop_project(p.id)
    p.status = "stopped"
    p.pid = None
    db.add(AuditLog(user_id=admin.id, action="admin.project.stop", detail=f"stopped project {p.id}"))
    db.commit()
    return {"ok": True}


@router.post("/projects/{project_id}/start")
def admin_start_project(project_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    from app.runtime.manager import start_project
    from app.services.project_service import get_env_dict
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    env = get_env_dict(db, p.id)
    result = start_project(p, env)
    if result.get("ok"):
        p.status = "running"
        p.pid = result.get("pid")
    db.add(AuditLog(user_id=admin.id, action="admin.project.start", detail=f"started project {p.id}"))
    db.commit()
    return {"ok": True}


# --- Activity & Audit ---

@router.get("/activity")
def admin_activity(db: Session = Depends(get_db), admin=Depends(require_admin)):
    from app.models.user import AuditLog
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(50).all()
    return [{"id": r.id, "admin": r.user_id, "action": r.action, "detail": r.detail, "created_at": r.created_at} for r in rows]


@router.get("/audit")
def admin_audit(db: Session = Depends(get_db), admin=Depends(require_admin), limit: int = 50):
    from app.models.user import AuditLog
    rows = db.query(AuditLog).filter(AuditLog.action == "admin.broadcast").order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [{"id": r.id, "admin": r.user_id, "detail": r.detail, "created_at": r.created_at} for r in rows]


# --- Broadcast System ---

@router.post("/broadcast", response_model=dict)
def broadcast_message(message: str = Body(...), target: str = Body("all"), user_ids: Optional[List[int]] = Body(None),
                     db: Session = Depends(get_db), admin=Depends(require_admin)):
    now = datetime.utcnow()
    from app.models.user import AuditLog
    db.add(AuditLog(user_id=admin.id, action="admin.broadcast", detail=f"broadcast to {target}: {message[:100]}"))
    db.commit()
    targets = []
    if target == "all":
        targets = db.query(User).all()
    elif target == "active":
        targets = db.query(User).filter(User.is_active == True, User.is_suspended == False).all()
    elif target == "selected":
        if user_ids:
            targets = db.query(User).filter(User.id.in_(user_ids)).all()
    for user in targets:
        db.add(AuditLog(user_id=user.id, action="user.broadcast_received", detail=f"received broadcast: {message[:100]}"))
    db.commit()
    return {"ok": True, "target": target, "targets_reached": len(targets), "message": message, "sent_at": now.isoformat()}


@router.post("/broadcast/preview")
def broadcast_preview(message: str = Body(...), target: str = Body("all"), user_ids: Optional[List[int]] = Body(None),
                     db: Session = Depends(get_db), admin=Depends(require_admin)):
    targets = []
    if target == "all":
        targets = db.query(User).all()
    elif target == "active":
        targets = db.query(User).filter(User.is_active == True, User.is_suspended == False).all()
    elif target == "selected":
        if user_ids:
            targets = db.query(User).filter(User.id.in_(user_ids)).all()
    return {"message": message, "target": target, "estimated_recipients": len(targets),
            "users": [{"id": u.id, "username": u.username, "is_active": u.is_active, "is_suspended": u.is_suspended} for u in targets]}


@router.get("/broadcast/history", response_model=List[dict])
def broadcast_history(db: Session = Depends(get_db), admin=Depends(require_admin), limit: int = 50):
    from app.models.user import AuditLog
    rows = db.query(AuditLog).filter(AuditLog.action == "admin.broadcast").order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [{"id": r.id, "admin": r.user_id, "detail": r.detail, "created_at": r.created_at} for r in rows]


# --- Subscription Renewal ---

@router.post("/users/renew/{user_id}")
def renew_subscription(user_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.duration_days = 30
    db.add(u)
    db.commit()
    db.refresh(u)
    return {"ok": True, "new_duration_days": u.duration_days}


# --- CPU monitoring ---

def _read_cpu():
    if psutil is not None:
        try:
            return {"cpu_percent": psutil.cpu_percent(interval=0.1)}
        except Exception:
            pass
    return {"cpu_percent": 0}


@router.get("/cpu-usage")
def cpu_usage(admin=Depends(require_admin)):
    return _read_cpu()


# --- Missing admin panel sections implementation ---

@router.get("/packages", response_model=List[dict])
def list_packages_admin(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """List all packages installed across all projects."""
    projects = db.query(Project).all()
    result = []
    for p in projects:
        pdir = project_dir(p.id)
        meta = RUNTIMES.get((p.runtime or "static").lower(), {})
        pm = meta.get("package_manager")
        deps_file = meta.get("deps_file")
        present = []
        if deps_file and (pdir / deps_file).exists():
            present.append(deps_file)
        candidates = ["requirements.txt", "package.json", "composer.json", "Gemfile", "go.mod", "Cargo.toml", "pom.xml", "build.gradle"]
        for c in candidates:
            if (pdir / c).exists():
                present.append(c)
        result.append({
            "project_id": p.id,
            "project_name": p.name,
            "runtime": p.runtime,
            "package_manager": pm,
            "present_files": present,
        })
    return result


@router.post("/packages/{project_id}/install", response_model=dict)
def install_package_admin(project_id: int, body: dict, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Install a package in a project (admin)."""
    from app.api.projects import install_package
    return install_package(project_id, body, db, None)


def _calc_exp(user: User) -> dict:
    """Calculate expiration status using the same logic as _calculate_expiration."""
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    if user.duration_days is None:
        return {"expires_at": None, "remaining_days": None, "is_expired": False, "days_since_creation": None}
    created = user.created_at or now
    # Handle naive created_at from SQLite
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    elif now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    expires_at = created + __import__('datetime').timedelta(days=user.duration_days)
    remaining = max((expires_at - now).days, 0)
    days_since = (now - created).days
    return {"expires_at": expires_at, "remaining_days": remaining, "is_expired": remaining < 0, "days_since_creation": days_since}


@router.get("/subscriptions", response_model=List[dict])
def list_subscriptions(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """List all user subscriptions."""
    users = db.query(User).all()
    result = []
    for u in users:
        exp = _calc_exp(u)
        project_count = db.query(Project).filter(Project.owner_id == u.id).count()
        running_projects = db.query(Project).filter(Project.owner_id == u.id, Project.status == "running").count()
        result.append({
            "user_id": u.id,
            "username": u.username,
            "duration_days": u.duration_days,
            "expires_at": exp["expires_at"],
            "remaining_days": exp["remaining_days"],
            "is_expired": exp["is_expired"],
            "max_projects": u.max_projects,
            "used_projects": project_count,
            "active_projects": running_projects,
        })
    return result


@router.post("/subscriptions/extend/{user_id}")
def extend_subscription(user_id: int, days: int = Body(...), db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Extend a user's subscription by days."""
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    u.duration_days = (u.duration_days or 0) + days
    u.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.add(AuditLog(user_id=admin.id, action="admin.user.renew", detail=f"extended subscription for {u.username} by {days}d"))
    db.commit()
    return {"ok": True, "new_duration_days": u.duration_days}


@router.get("/tickets", response_model=List[dict])
def list_tickets(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """List all tickets."""
    from app.models.ticket import Ticket
    rows = db.query(Ticket).order_by(Ticket.created_at.desc()).limit(100).all()
    return [{
        "id": r.id, "user_id": r.user_id, "subject": r.subject, "status": r.status,
        "priority": r.priority, "created_at": r.created_at, "is_resolved": r.is_resolved
    } for r in rows]


@router.post("/tickets", response_model=dict)
def create_ticket(subject: str = Body(...), message: str = Body(...), user_id: int = Body(None), db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Create a new ticket."""
    from app.models.ticket import Ticket
    t = Ticket(subject=subject, message=message, user_id=user_id, status="open", priority="medium")
    db.add(t)
    db.commit()
    return {"ok": True, "ticket_id": t.id}


@router.post("/tickets/{ticket_id}/respond")
def ticket_respond(ticket_id: int, message: str = Body(...), db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Admin responds to a ticket."""
    from app.models.ticket import Ticket
    t = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Ticket not found")
    t.admin_response = message
    t.status = "closed"
    db.commit()
    return {"ok": True}


@router.get("/notifications", response_model=List[dict])
def list_notifications(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """List notifications."""
    from app.models.notification import Notification
    rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(50).all()
    return [{
        "id": r.id, "user_id": r.user_id, "title": r.title, "message": r.message,
        "type": r.type, "is_read": r.is_read, "created_at": r.created_at
    } for r in rows]


@router.post("/notifications", response_model=dict)
def create_notification(title: str = Body(...), message: str = Body(...), user_id: int = Body(None), db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Create a notification."""
    from app.models.notification import Notification
    n = Notification(title=title, message=message, user_id=user_id, type="info")
    db.add(n)
    db.commit()
    return {"ok": True}


@router.get("/website-settings", response_model=dict)
def website_settings(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Get website settings."""
    from app.models.setting import Setting
    keys = ["site_name", "site_description", "support_email", "telegram_username", "telegram_direct_url"]
    result = {}
    for k in keys:
        s = db.query(Setting).filter(Setting.key == k).first()
        result[k] = s.value if s else ""
    return result


@router.get("/public/settings", response_model=dict)
def public_website_settings(db: Session = Depends(get_db)):
    """Public website settings (contact info) for any visitor."""
    from app.models.setting import Setting
    result = {"telegram_username": "", "telegram_direct_url": ""}
    for k in list(result.keys()):
        s = db.query(Setting).filter(Setting.key == k).first()
        if s:
            result[k] = s.value
    return result


@router.post("/website-settings")
def update_website_settings(data: dict, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Update website settings."""
    from app.models.setting import Setting
    for k, v in data.items():
        s = db.query(Setting).filter(Setting.key == k).first()
        if not s:
            s = Setting(key=k, value=str(v))
            db.add(s)
        else:
            s.value = str(v)
        db.commit()
    return {"ok": True}


@router.get("/security-logs")
def security_logs(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Get security logs."""
    from app.models.user import AuditLog
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [{
        "id": r.id, "user_id": r.user_id, "action": r.action, "detail": r.detail,
        "ip_address": r.ip_address, "created_at": r.created_at
    } for r in rows]


@router.get("/hosting-providers")
def hosting_providers(db: Session = Depends(get_db), admin=Depends(require_admin)):
    """List hosting providers configuration."""
    from app.models.hosting_provider import HostingProvider
    rows = db.query(HostingProvider).all()
    return [{
        "id": r.id, "name": r.name, "type": r.type, "config": r.config,
        "is_active": r.is_active, "created_at": r.created_at
    } for r in rows]


@router.post("/hosting-providers")
def create_hosting_provider(data: dict, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Create a hosting provider configuration."""
    from app.models.hosting_provider import HostingProvider
    hp = HostingProvider(name=data["name"], type=data["type"], config=data.get("config", {}), is_active=data.get("is_active", True))
    db.add(hp)
    db.commit()
    return {"ok": True}


@router.delete("/hosting-providers/{provider_id}")
def delete_hosting_provider(provider_id: int, db: Session = Depends(get_db), admin=Depends(require_admin)):
    """Delete a hosting provider."""
    from app.models.hosting_provider import HostingProvider
    hp = db.query(HostingProvider).filter(HostingProvider.id == provider_id).first()
    if not hp:
        raise HTTPException(status_code=404, detail="Hosting provider not found")
    db.delete(hp)
    db.commit()
    return {"ok": True}
