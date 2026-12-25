import subprocess, os, shlex
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pathlib import Path
from app.core.security import get_db, get_current_user
from app.services.project_service import get_project_owned, log_activity
from app.runtime.manager import project_dir, RUNTIMES, append_log

router = APIRouter(prefix="/api/projects/{project_id}/packages", tags=["packages"])


@router.get("")
def list_packages(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    pdir = project_dir(p.id)
    meta = RUNTIMES.get((p.runtime or "").lower(), {})
    pm = meta.get("package_manager")
    deps_file = meta.get("deps_file")
    found = None
    content = None
    if deps_file:
        f = pdir / deps_file
        if f.exists():
            found = deps_file
            try:
                content = f.read_text(encoding="utf-8", errors="replace")[:20000]
            except Exception:
                content = None
    # also look for common files
    candidates = ["requirements.txt", "package.json", "composer.json", "Gemfile", "go.mod", "Cargo.toml", "pom.xml", "build.gradle"]
    present = [c for c in candidates if (pdir / c).exists()]
    return {
        "runtime": p.runtime,
        "package_manager": pm,
        "deps_file": found,
        "deps_content": content,
        "present_files": present,
    }


def _run_cmd(cmd: str, cwd: Path, project_id: int, timeout: int = 300) -> dict:
    append_log(project_id, f"\n$ {cmd}\n")
    try:
        r = subprocess.run(
            ["bash", "-lc", cmd],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            env={**os.environ, "PIP_DISABLE_PIP_VERSION_CHECK": "1"},
        )
        out = (r.stdout or "") + (("\n" + r.stderr) if r.stderr else "")
        # cap log size written
        append_log(project_id, out[-8000:])
        return {"ok": r.returncode == 0, "exit_code": r.returncode, "output": out[-12000:]}
    except subprocess.TimeoutExpired:
        append_log(project_id, "ERROR: Command timed out\n")
        return {"ok": False, "exit_code": -1, "output": "Command timed out"}
    except Exception as e:
        append_log(project_id, f"ERROR: {e}\n")
        return {"ok": False, "exit_code": -1, "output": str(e)}


@router.post("/install")
def install_package(project_id: int, body: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    pkg = (body.get("package") or "").strip()
    meta = RUNTIMES.get((p.runtime or "").lower(), {})
    pm = meta.get("package_manager")
    if not pkg:
        # install from deps file
        runtime = (p.runtime or "").lower()
        if runtime == "python" and (project_dir(p.id) / "requirements.txt").exists():
            cmd = "pip install -r requirements.txt"
        elif runtime in ("node", "javascript", "typescript") and (project_dir(p.id) / "package.json").exists():
            cmd = "npm install"
        elif runtime == "php" and (project_dir(p.id) / "composer.json").exists():
            cmd = "composer install"
        elif runtime == "ruby" and (project_dir(p.id) / "Gemfile").exists():
            cmd = "bundle install"
        elif runtime == "go" and (project_dir(p.id) / "go.mod").exists():
            cmd = "go mod download"
        else:
            raise HTTPException(status_code=400, detail="No package specified and no known deps file found")
    else:
        # basic sanitization - no shell metacharacters
        if any(c in pkg for c in ";&|`$><\n\r"):
            raise HTTPException(status_code=400, detail="Invalid package name")
        tmpl = meta.get("install_cmd")
        if not tmpl:
            # generic fallbacks
            if pm == "pip":
                tmpl = "pip install {pkg}"
            elif pm == "npm":
                tmpl = "npm install {pkg}"
            else:
                raise HTTPException(status_code=400, detail=f"No package manager configured for runtime {p.runtime}")
        cmd = tmpl.format(pkg=pkg)

    result = _run_cmd(cmd, project_dir(p.id), p.id)
    log_activity(db, user.id, p.id, "package.install", f"{cmd} -> {'ok' if result['ok'] else 'fail'}")
    return result


@router.post("/uninstall")
def uninstall_package(project_id: int, body: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    pkg = (body.get("package") or "").strip()
    if not pkg:
        raise HTTPException(status_code=400, detail="Package name required")
    if any(c in pkg for c in ";&|`$><\n\r"):
        raise HTTPException(status_code=400, detail="Invalid package name")
    meta = RUNTIMES.get((p.runtime or "").lower(), {})
    tmpl = meta.get("uninstall_cmd")
    if not tmpl:
        pm = meta.get("package_manager")
        if pm == "pip":
            tmpl = "pip uninstall -y {pkg}"
        elif pm == "npm":
            tmpl = "npm uninstall {pkg}"
        else:
            raise HTTPException(status_code=400, detail="No uninstall command for this runtime")
    cmd = tmpl.format(pkg=pkg)
    result = _run_cmd(cmd, project_dir(p.id), p.id)
    log_activity(db, user.id, p.id, "package.uninstall", f"{cmd} -> {'ok' if result['ok'] else 'fail'}")
    return result


@router.post("/run")
def run_command(project_id: int, body: dict, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """Run a whitelisted build/install command in project dir (not arbitrary shell - use terminal for that)."""
    p = get_project_owned(db, project_id, user)
    cmd = (body.get("command") or "").strip()
    if not cmd:
        raise HTTPException(status_code=400, detail="Command required")
    # Allow only safe-ish common commands (build/install tools). For arbitrary commands, use terminal.
    allowed_prefixes = (
        "npm ", "npx ", "pip ", "python ", "python3 ", "node ", "composer ",
        "mvn ", "gradle ", "go ", "cargo ", "bundle ", "gem ", "dotnet ",
        "gcc ", "g++ ", "make", "php ", "ruby ", "perl ", "bash ", "sh ",
        "ls", "cat ", "echo ", "pwd", "env", "mkdir ", "cp ", "mv "
    )
    if not any(cmd == pfx.strip() or cmd.startswith(pfx) for pfx in allowed_prefixes):
        raise HTTPException(status_code=400, detail="Command not allowed via this endpoint. Use the Terminal for arbitrary commands.")
    result = _run_cmd(cmd, project_dir(p.id), p.id, timeout=300)
    log_activity(db, user.id, p.id, "package.command", f"{cmd[:100]} -> {'ok' if result['ok'] else 'fail'}")
    return result
