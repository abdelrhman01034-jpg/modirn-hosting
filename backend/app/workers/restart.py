"""Background supervisor for project processes.

The runtime manager tracks live child processes in memory. When the API server
is restarted that table is empty, even though child apps may still be running.
This worker reconciles the database status with reality on startup and then
periodically:

- adopts live processes into the runtime manager
- restarts crashed projects that opted into auto-restart
- marks crashed projects as stopped when auto-restart is disabled
"""
import logging
import threading
import time
from datetime import datetime, timezone

from app.models.db import SessionLocal
from app.models.project import Project
from app.models.user import User
from app.runtime.manager import adopt_process, project_status, start_project
from app.services.project_service import get_env_dict, log_activity

logger = logging.getLogger("bodi.supervisor")

_STOP = threading.Event()
_THREAD = None
INTERVAL_SECONDS = 15


def reconcile_once():
    db = SessionLocal()
    try:
        projects = db.query(Project).filter(Project.status == "running").all()
        for project in projects:
            running, pid = project_status(project.id)

            if not running and project.pid and adopt_process(project.id, project.pid):
                logger.info("Adopted running process for project %s (pid=%s)", project.id, project.pid)
                continue

            if running:
                if project.pid != pid:
                    project.pid = pid
                    db.commit()
                continue

            owner = db.query(User).filter(User.id == project.owner_id).first()
            if project.auto_restart and owner and owner.is_active and not owner.is_suspended:
                result = start_project(project, get_env_dict(db, project.id))
                if result.get("ok"):
                    project.status = "running"
                    project.pid = result.get("pid")
                    project.last_started_at = datetime.now(timezone.utc)
                    project.last_exit_code = None
                    log_activity(db, owner.id, project.id, "project.auto_restart", "Restarted after crash/reboot")
                    logger.info("Auto-restarted project %s", project.id)
                else:
                    project.status = "error"
                    log_activity(db, owner.id, project.id, "project.auto_restart_failed", result.get("message"))
                    logger.warning("Auto-restart failed for project %s: %s", project.id, result.get("message"))
                db.commit()
            else:
                project.status = "stopped"
                project.pid = None
                project.last_stopped_at = datetime.now(timezone.utc)
                db.commit()
    except Exception:
        logger.exception("Supervisor reconcile failed")
    finally:
        db.close()


def _run():
    while not _STOP.is_set():
        reconcile_once()
        _STOP.wait(INTERVAL_SECONDS)


def start_supervisor():
    global _THREAD
    if _THREAD and _THREAD.is_alive():
        return
    _STOP.clear()
    reconcile_once()
    _THREAD = threading.Thread(target=_run, name="bodi-supervisor", daemon=True)
    _THREAD.start()


def stop_supervisor():
    _STOP.set()
    if _THREAD and _THREAD.is_alive():
        _THREAD.join(timeout=2)
