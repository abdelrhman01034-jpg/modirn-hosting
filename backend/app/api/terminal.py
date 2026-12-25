import asyncio
import os
import pty
import signal
import json
import struct
import shlex
import fcntl
import termios
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.security import decode_token
from app.models.db import SessionLocal
from app.models.user import User, SessionToken
from app.models.project import Project
from app.runtime.manager import project_dir
from app.core.config import settings

router = APIRouter(tags=["terminal"])


def _auth_ws(token: str):
    if not token:
        return None
    try:
        payload = decode_token(token)
    except Exception:
        return None
    user_id = payload.get("sub")
    jti = payload.get("jti")
    db = SessionLocal()
    try:
        if jti:
            st = db.query(SessionToken).filter(SessionToken.jti == jti, SessionToken.revoked == False).first()
            if not st:
                return None
        user = db.query(User).filter(User.id == int(user_id)).first()
        if not user or not user.is_active or user.is_suspended:
            return None
        return {"id": user.id, "role": user.role}
    finally:
        db.close()


def _get_project_for_user(project_id: int, user_info: dict):
    db = SessionLocal()
    try:
        p = db.query(Project).filter(Project.id == project_id).first()
        if not p:
            return None
        if user_info["role"] != "admin" and p.owner_id != user_info["id"]:
            return None
        owner = db.query(User).filter(User.id == p.owner_id).first()
        return {"id": p.id, "working_dir": p.working_dir or ".", "name": p.name, "owner_id": p.owner_id, "max_disk_mb": (owner.max_disk_mb if owner else 0)}
    finally:
        db.close()


@router.websocket("/ws/terminal/{project_id}")
async def terminal_ws(websocket: WebSocket, project_id: int, token: str = ""):
    # token also accepted via cookie or query
    if not token:
        token = websocket.cookies.get("bodi_token", "")
    if not token:
        # try query param already captured
        pass
    user = _auth_ws(token)
    if not user:
        await websocket.close(code=4401)
        return
    proj = _get_project_for_user(project_id, user)
    if not proj:
        await websocket.close(code=4404)
        return

    await websocket.accept()

    base = project_dir(project_id).resolve()
    cwd = (base / (proj["working_dir"] or ".")).resolve()
    if not str(cwd).startswith(str(base)):
        cwd = base
    cwd.mkdir(parents=True, exist_ok=True)

    # Spawn a shell in a PTY
    master_fd, slave_fd = pty.openpty()

    # default size
    try:
        fcntl.ioctl(slave_fd, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
    except Exception:
        pass

    env = os.environ.copy()
    env["TERM"] = "xterm-256color"
    env["HOME"] = str(cwd)
    env["PWD"] = str(cwd)
    env["PS1"] = r"\[\e[1;32m\]bodi\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ "
    env["BODI_PROJECT_ID"] = str(project_id)
    env["BODI_PROJECT_STORAGE_LIMIT_MB"] = str(proj.get("max_disk_mb") or 0)

    # Use bash if available
    shell = "/data/data/com.termux/files/usr/bin/bash" if os.path.exists("/data/data/com.termux/files/usr/bin/bash") else (os.environ.get("SHELL") or "/bin/sh")

    # Enforce a per-process file-size limit as a best-effort guard (ulimit -f in KB).
    # This does not replace server-side API enforcement but prevents simple oversized file creation from shell.
    pre_cmd = "ulimit -t 3600; ulimit -n 256;"
    limit_mb = int(proj.get("max_disk_mb") or 0)
    if limit_mb > 0:
        # compute current used across owner projects
        try:
            from app.services.project_service import user_storage_used_mb
            db2 = SessionLocal()
            try:
                used_mb = user_storage_used_mb(db2, proj["owner_id"])
            finally:
                db2.close()
            remaining_mb = max(1, int(limit_mb - used_mb))
            # ulimit -f takes KB
            pre_cmd += f" ulimit -f {remaining_mb * 1024};"
        except Exception:
            pre_cmd += f" ulimit -f {limit_mb * 1024};"
    shell_cmd = f"{pre_cmd} exec {shlex.quote(shell)} -i"

    try:
        proc = await asyncio.create_subprocess_exec(
            shell, "-lc", shell_cmd,
            stdin=slave_fd,
            stdout=slave_fd,
            stderr=slave_fd,
            cwd=str(cwd),
            env=env,
            start_new_session=True,
        )
    except Exception as e:
        os.close(master_fd)
        os.close(slave_fd)
        await websocket.send_text(f"\r\nFailed to start shell: {e}\r\n")
        await websocket.close()
        return

    os.close(slave_fd)

    loop = asyncio.get_event_loop()
    stop_event = asyncio.Event()

    async def read_pty():
        try:
            while not stop_event.is_set():
                try:
                    data = await loop.run_in_executor(None, os.read, master_fd, 4096)
                except (OSError, BlockingIOError):
                    await asyncio.sleep(0.05)
                    continue
                if not data:
                    break
                await websocket.send_text(data.decode("utf-8", errors="replace"))
        except Exception:
            pass
        finally:
            stop_event.set()

    async def read_ws():
        try:
            while not stop_event.is_set():
                msg = await websocket.receive()
                if "text" in msg and msg["text"] is not None:
                    text = msg["text"]
                    # support control messages as JSON
                    if text.startswith("{") and text.endswith("}"):
                        try:
                            obj = json.loads(text)
                            if obj.get("type") == "resize":
                                cols = int(obj.get("cols", 80))
                                rows = int(obj.get("rows", 24))
                                fcntl.ioctl(master_fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
                                continue
                            if obj.get("type") == "kill":
                                try:
                                    os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
                                except Exception:
                                    pass
                                continue
                        except Exception:
                            pass
                    os.write(master_fd, text.encode("utf-8"))
                elif "bytes" in msg and msg["bytes"] is not None:
                    os.write(master_fd, msg["bytes"])
                elif msg.get("type") == "websocket.disconnect":
                    break
        except WebSocketDisconnect:
            pass
        except Exception:
            pass
        finally:
            stop_event.set()

    tasks = [asyncio.create_task(read_pty()), asyncio.create_task(read_ws())]
    await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    stop_event.set()
    # cleanup
    try:
        os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
    except Exception:
        pass
    try:
        proc.terminate()
    except Exception:
        pass
    try:
        os.close(master_fd)
    except Exception:
        pass
    for t in tasks:
        t.cancel()
    try:
        await websocket.close()
    except Exception:
        pass
