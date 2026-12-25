import os
import shutil
from pathlib import Path
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.security import get_db, get_current_user
from app.core.config import settings
from app.models.project import Project, EnvVar, Deployment, Domain, ActivityLog
from app.schemas.schemas import ProjectCreate, ProjectUpdate, ProjectOut
from app.services.project_service import create_project, get_project_owned, get_env_dict, log_activity
from app.runtime.manager import start_project, stop_project, restart_project, project_status, read_log, project_dir, detect_runtime, list_runtimes, get_stats

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("/runtimes")
def runtimes(user=Depends(get_current_user)):
    return {"runtimes": list_runtimes(), "runtime_mode": settings.RUNTIME_MODE}


@router.get("", response_model=List[ProjectOut])
def list_projects(db: Session = Depends(get_db), user=Depends(get_current_user)):
    q = db.query(Project)
    if user.role != "admin":
        q = q.filter(Project.owner_id == user.id)
    return q.order_by(Project.created_at.desc()).all()


@router.post("", response_model=ProjectOut)
def create(data: ProjectCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return create_project(db, user, data)


@router.get("/{project_id}", response_model=ProjectOut)
def get_one(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    return get_project_owned(db, project_id, user)


@router.patch("/{project_id}", response_model=ProjectOut)
def update(project_id: int, data: ProjectUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    for field, value in data.dict(exclude_unset=True).items():
        if field == "runtime" and value:
            from app.runtime.manager import RUNTIMES
            if value not in RUNTIMES:
                raise HTTPException(status_code=400, detail="Unsupported runtime")
        if field == "working_dir" and value:
            # normalize and prevent traversal
            safe = value.replace("\\", "/").lstrip("/")
            if ".." in safe.split("/"):
                raise HTTPException(status_code=400, detail="Invalid working directory")
            value = safe or "."
        setattr(p, field, value)
    db.commit()
    db.refresh(p)
    log_activity(db, user.id, p.id, "project.update", f"Updated project {p.name}")
    return p


@router.delete("/{project_id}")
def delete(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    # stop if running
    try:
        stop_project(p.id)
    except Exception:
        pass
    # remove files
    pdir = project_dir(p.id)
    if pdir.exists():
        shutil.rmtree(pdir, ignore_errors=True)
    # remove logs
    lp = Path(settings.LOGS_ROOT) / f"project_{p.id}.log"
    if lp.exists():
        try: lp.unlink()
        except Exception: pass
    name = p.name
    db.delete(p)
    db.commit()
    log_activity(db, user.id, None, "project.delete", f"Deleted project {name} (id={project_id})")
    return {"ok": True}


@router.post("/{project_id}/start")
def start(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    env = get_env_dict(db, p.id)
    result = start_project(p, env)
    if result.get("ok"):
        p.status = "running"
        p.pid = result.get("pid")
        p.last_started_at = datetime.now(timezone.utc)
        p.last_exit_code = None
    else:
        p.status = "error"
    db.commit()
    log_activity(db, user.id, p.id, "project.start", result.get("message"))
    return {"project": ProjectOut.from_orm(p), "result": result}


@router.post("/{project_id}/stop")
def stop(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    result = stop_project(p.id)
    p.status = "stopped"
    p.pid = None
    p.last_stopped_at = datetime.now(timezone.utc)
    db.commit()
    log_activity(db, user.id, p.id, "project.stop", result.get("message"))
    return {"project": ProjectOut.from_orm(p), "result": result}


@router.post("/{project_id}/restart")
def restart(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    env = get_env_dict(db, p.id)
    result = restart_project(p, env)
    if result.get("ok"):
        p.status = "running"
        p.pid = result.get("pid")
        p.last_started_at = datetime.now(timezone.utc)
    else:
        p.status = "error"
    db.commit()
    log_activity(db, user.id, p.id, "project.restart", result.get("message"))
    return {"project": ProjectOut.from_orm(p), "result": result}


@router.get("/{project_id}/status")
def status(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    st = project_status(p.id)
    # reconcile DB status
    actual = "running" if st["running"] else "stopped"
    if p.status in ("running", "starting") and not st["running"]:
        # process died
        p.status = "stopped"
        p.pid = None
        db.commit()
    elif st["running"] and p.status != "running":
        p.status = "running"
        p.pid = st.get("pid")
        db.commit()
    return {"status": p.status, "running": st["running"], "pid": st.get("pid"), "port": p.port, "public_slug": p.public_slug}


@router.get("/{project_id}/stats")
def stats(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    s = get_stats(p.id)
    # disk usage (calculated server-side for enforcement/monitoring)
    pdir = project_dir(p.id)
    total = 0
    for root, dirs, files in os.walk(pdir):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except Exception:
                pass
    disk_mb = round(total / (1024 * 1024), 2)
    # Only admins see storage/disk numbers; normal users get resource stats without storage quota details.
    s["limits"] = {"max_ram_mb": p.max_ram_mb, "max_cpu_percent": p.max_cpu_percent}
    if getattr(user, "role", "") == "admin":
        s["limits"]["max_disk_mb"] = p.max_disk_mb
        s["disk_mb"] = disk_mb
        s["disk_percent"] = round((disk_mb / p.max_disk_mb) * 100, 2) if p.max_disk_mb else 0
    return s


@router.get("/{project_id}/logs")
def logs(project_id: int, tail: int = 400, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    return {"logs": read_log(p.id, tail=tail)}


@router.post("/{project_id}/detect")
def detect(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    runtime = detect_runtime(project_dir(p.id))
    return {"detected": runtime, "current": p.runtime}
