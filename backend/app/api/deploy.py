import os
import secrets
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, FileResponse, PlainTextResponse
from sqlalchemy.orm import Session
from pathlib import Path
from app.core.security import get_db, get_current_user
from app.core.config import settings
from app.models.project import Project, Domain, Deployment
from app.schemas.schemas import DomainCreate, DomainOut
from app.services.project_service import get_project_owned, log_activity
from app.runtime.manager import project_dir

router = APIRouter(tags=["deploy"])


@router.get("/api/projects/{project_id}/deployments")
def list_deployments(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    rows = db.query(Deployment).filter(Deployment.project_id == p.id).order_by(Deployment.created_at.desc()).limit(50).all()
    return [{"id": r.id, "status": r.status, "log": r.log, "created_at": r.created_at, "finished_at": r.finished_at} for r in rows]


@router.post("/api/projects/{project_id}/deploy")
def deploy(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    """
    Deployment in this platform means: mark the project as deployed and make it accessible via public URL.
    - For static projects: served directly by the platform under /apps/{public_slug}/
    - For backend projects: the running process is reachable via reverse-proxy config (documented) or the assigned port.
    This performs a real deployment record + status update. Actual reverse-proxy wiring depends on host setup (nginx/caddy).
    """
    p = get_project_owned(db, project_id, user)
    if not p.public_slug:
        p.public_slug = f"{p.slug}-{secrets.token_hex(3)}"
    dep = Deployment(project_id=p.id, status="running", log="Starting deployment...\n")
    db.add(dep)
    p.deploy_status = "deploying"
    db.commit()
    db.refresh(dep)

    try:
        log_lines = []
        log_lines.append(f"Project: {p.name} (id={p.id}, runtime={p.runtime})")
        log_lines.append(f"Public slug: {p.public_slug}")
        log_lines.append(f"Port: {p.port}")
        pdir = project_dir(p.id)
        files = list(pdir.rglob("*"))
        file_count = sum(1 for f in files if f.is_file())
        log_lines.append(f"Files found: {file_count}")

        if p.runtime == "static":
            index = pdir / "index.html"
            if not index.exists():
                # try to find one
                htmls = list(pdir.glob("*.html"))
                if htmls:
                    log_lines.append(f"index.html not found, but found {htmls[0].name}")
                else:
                    log_lines.append("WARNING: No index.html found. Static deploy will show directory listing fallback.")
            public_url = f"{settings.PUBLIC_BASE_URL.rstrip('/')}/apps/{p.public_slug}/"
            log_lines.append(f"Static site deployed.")
            log_lines.append(f"Public URL: {public_url}")
            log_lines.append("NOTE: For production on a real domain, configure nginx/caddy to serve this path or proxy to the platform.")
        else:
            public_url = f"{settings.PUBLIC_BASE_URL.rstrip('/')}/apps/{p.public_slug}/"
            log_lines.append(f"Backend app deployment recorded.")
            log_lines.append(f"Assigned internal port: {p.port}")
            log_lines.append(f"Public URL (via platform proxy): {public_url}")
            log_lines.append("IMPORTANT: Ensure the app listens on 0.0.0.0 and uses the PORT env var.")
            log_lines.append("For direct external access on a VPS, configure your reverse proxy (nginx/caddy) to forward the domain to 127.0.0.1:{port}.".format(port=p.port))

        dep.status = "success"
        dep.log = "\n".join(log_lines)
        dep.finished_at = datetime.now(timezone.utc)
        p.deploy_status = "deployed"
        p.last_deploy_at = datetime.now(timezone.utc)
        db.commit()
        log_activity(db, user.id, p.id, "project.deploy", "Deployment succeeded")
        return {"ok": True, "deployment_id": dep.id, "public_url": f"{settings.PUBLIC_BASE_URL.rstrip('/')}/apps/{p.public_slug}/", "log": dep.log}
    except Exception as e:
        dep.status = "failed"
        dep.log = (dep.log or "") + f"\nERROR: {e}"
        dep.finished_at = datetime.now(timezone.utc)
        p.deploy_status = "failed"
        db.commit()
        raise HTTPException(status_code=500, detail=str(e))


# ---- Domain management ----
@router.get("/api/projects/{project_id}/domains", response_model=list[DomainOut])
def list_domains(project_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    return db.query(Domain).filter(Domain.project_id == p.id).order_by(Domain.created_at.desc()).all()


@router.post("/api/projects/{project_id}/domains", response_model=DomainOut)
def add_domain(project_id: int, data: DomainCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    host = data.hostname.strip().lower()
    if not host or " " in host or "/" in host:
        raise HTTPException(status_code=400, detail="Invalid hostname")
    existing = db.query(Domain).filter(Domain.hostname == host).first()
    if existing:
        raise HTTPException(status_code=400, detail="Domain already registered")
    d = Domain(project_id=p.id, hostname=host, verified=False, ssl_status="pending")
    db.add(d)
    # also set as custom_domain on project for convenience
    p.custom_domain = host
    db.commit()
    db.refresh(d)
    log_activity(db, user.id, p.id, "domain.add", f"Added domain {host}")
    return d


@router.delete("/api/projects/{project_id}/domains/{domain_id}")
def delete_domain(project_id: int, domain_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    p = get_project_owned(db, project_id, user)
    d = db.query(Domain).filter(Domain.id == domain_id, Domain.project_id == p.id).first()
    if not d:
        raise HTTPException(status_code=404, detail="Domain not found")
    host = d.hostname
    db.delete(d)
    if p.custom_domain == host:
        p.custom_domain = None
    db.commit()
    log_activity(db, user.id, p.id, "domain.delete", f"Removed domain {host}")
    return {"ok": True}


# ---- Public app serving (static sites + proxy info) ----
@router.get("/apps/{public_slug}/")
@router.get("/apps/{public_slug}/{path:path}")
def serve_app(public_slug: str, path: str = "", db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.public_slug == public_slug).first()
    if not p:
        raise HTTPException(status_code=404, detail="App not found")

    pdir = project_dir(p.id).resolve()
    # For static runtime, serve files directly
    if (p.runtime or "static").lower() == "static":
        req_path = (path or "index.html").lstrip("/")
        target = (pdir / req_path).resolve()
        if not str(target).startswith(str(pdir)):
            raise HTTPException(status_code=400, detail="Invalid path")
        if target.is_dir():
            target = target / "index.html"
        if not target.exists() or not target.is_file():
            # SPA-ish fallback to index.html
            index = pdir / "index.html"
            if index.exists():
                return FileResponse(str(index))
            raise HTTPException(status_code=404, detail="File not found")
        return FileResponse(str(target))

    # For non-static apps: if running, show an info/proxy hint page.
    # A real production setup uses nginx/caddy to reverse-proxy the domain to the app port.
    # We provide a simple redirect-like page with the port info.
    running = p.status == "running"
    html = f"""<!doctype html>
<html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>
<title>{p.name} - BODI HOSTING</title>
<style>body{{font-family:system-ui;background:#0b1020;color:#e8eefc;padding:40px}} .card{{max-width:720px;margin:0 auto;background:#141b2d;border:1px solid #26304a;border-radius:16px;padding:28px}}
h1{{color:#7cf7c5;margin-top:0}} code{{background:#0b1020;padding:2px 6px;border-radius:6px}} .muted{{color:#9fb0d0}} .status{{display:inline-block;padding:4px 10px;border-radius:999px;background:{'#123d2a' if running else '#3d1a1a'};color:{'#7cf7c5' if running else '#ff9b9b'}}}</style>
</head><body><div class='card'>
<h1>{p.name}</h1>
<p><span class='status'>{'RUNNING' if running else 'STOPPED'}</span></p>
<p class='muted'>This is a <strong>{p.runtime}</strong> application hosted on BODI HOSTING.</p>
<p>Internal port: <code>{p.port}</code></p>
<p class='muted'>Public reverse-proxy routing for backend apps is configured at the infrastructure layer (Nginx/Caddy). In production, point your domain to this server and proxy to <code>127.0.0.1:{p.port}</code>. See the README for the Nginx config example.</p>
<p class='muted'>If you are the owner, open the dashboard to manage this server.</p>
</div></body></html>"""
    return HTMLResponse(content=html)
