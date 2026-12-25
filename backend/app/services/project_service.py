import os, re, shutil, secrets, socket
from pathlib import Path
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from fastapi import HTTPException
from app.models.project import Project, EnvVar, ActivityLog, Deployment
from app.models.user import User
from app.core.config import settings
from app.runtime.manager import project_dir, list_runtimes, RUNTIMES, detect_runtime

SLUG_RE = re.compile(r'[^a-z0-9\-]+')


def slugify(name: str) -> str:
    s = name.strip().lower().replace(' ', '-')
    s = SLUG_RE.sub('-', s).strip('-')
    return s[:60] or secrets.token_hex(4)


def ensure_unique_slug(db: Session, owner_id: int, base: str) -> str:
    slug = base
    n = 1
    while db.query(Project).filter(Project.owner_id == owner_id, Project.slug == slug).first():
        n += 1
        slug = f"{base}-{n}"
    return slug


def allocate_port(db: Session) -> int:
    # pick a free port in range not used by other projects
    used = {p.port for p in db.query(Project).filter(Project.port != None).all()}
    for port in range(settings.APP_PORT_MIN, settings.APP_PORT_MAX):
        if port in used:
            continue
        # also check OS
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.2)
            try:
                s.bind(("0.0.0.0", port))
            except OSError:
                continue
        return port
    raise HTTPException(status_code=500, detail="No free ports available in configured range")


def _dir_size_bytes(path: Path) -> int:
    total = 0
    if not path.exists():
        return 0
    for root, dirs, files in os.walk(path, followlinks=False):
        for f in files:
            try:
                fp = os.path.join(root, f)
                if not os.path.islink(fp):
                    total += os.path.getsize(fp)
            except Exception:
                pass
    return total


def user_storage_used_mb(db: Session, user_id: int) -> float:
    """Total storage used by all projects owned by user (MB)."""
    projects = db.query(Project).filter(Project.owner_id == user_id).all()
    total = 0
    for p in projects:
        total += _dir_size_bytes(project_dir(p.id))
    return round(total / (1024 * 1024), 2)


def project_storage_used_mb(project_id: int) -> float:
    return round(_dir_size_bytes(project_dir(project_id)) / (1024 * 1024), 2)


def check_user_storage_limit(db: Session, owner: User, additional_bytes: int = 0) -> None:
    """Raise 400 if adding additional_bytes would exceed user's storage limit."""
    limit_mb = int(getattr(owner, "max_disk_mb", 0) or 0)
    if limit_mb <= 0:
        return
    used = user_storage_used_mb(db, owner.id)
    projected = used + (max(additional_bytes, 0) / (1024 * 1024))
    if projected > limit_mb:
        raise HTTPException(status_code=400, detail=f"Storage limit exceeded. Used {used:.2f} MB of {limit_mb} MB limit.")


def check_project_storage_limit(db: Session, project: Project, additional_bytes: int = 0) -> None:
    """Raise 400 if project/user would exceed storage limit after adding bytes."""
    owner = db.query(User).filter(User.id == project.owner_id).first()
    if not owner:
        return
    check_user_storage_limit(db, owner, additional_bytes=additional_bytes)


def _check_project_quota(db: Session, owner: User) -> bool:
    """Check if user has remaining project quota. Returns True if quota available."""
    if owner.is_suspended:
        return False
    # Check expiration - expired users cannot create new projects
    now = datetime.now(timezone.utc)
    if owner.duration_days is not None:
        created = owner.created_at or now
        if getattr(created, "tzinfo", None) is None:
            created = created.replace(tzinfo=timezone.utc)
        expires_at = created + timedelta(days=owner.duration_days)
        if now > expires_at:
            return False
    count = db.query(Project).filter(Project.owner_id == owner.id).count()
    if count >= (owner.max_projects or 0):
        return False
    return True


def create_project(db: Session, owner: User, data) -> Project:
    if not _check_project_quota(db, owner):
        raise HTTPException(status_code=400, detail="Project limit reached or account expired")

    runtime = (data.runtime or "static").lower()
    if runtime not in RUNTIMES:
        raise HTTPException(status_code=400, detail=f"Unsupported runtime: {runtime}")

    base = slugify(data.name)
    slug = ensure_unique_slug(db, owner.id, base)
    port = allocate_port(db)
    public_slug = f"{slug}-{secrets.token_hex(3)}"

    project = Project(
        owner_id=owner.id,
        name=data.name.strip(),
        slug=slug,
        runtime=runtime,
        description=data.description,
        start_command=data.start_command,
        build_command=data.build_command,
        entry_file=data.entry_file,
        working_dir=".",
        port=port,
        status="stopped",
        public_slug=public_slug,
        deploy_status="not_deployed",
        max_ram_mb=owner.max_ram_mb,
        max_cpu_percent=owner.max_cpu_percent,
        max_disk_mb=owner.max_disk_mb,
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    # create project directory with a starter file
    pdir = project_dir(project.id)
    _scaffold_project(pdir, runtime, project.name)

    log_activity(db, owner.id, project.id, "project.create", f"Created project {project.name} ({runtime})")
    return project


def _scaffold_project(pdir: Path, runtime: str, name: str):
    # Only scaffold if empty
    if any(pdir.iterdir()):
        return
    if runtime == "static":
        (pdir / "index.html").write_text(f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>{name}</title>
  <style>
    body {{ font-family: system-ui, sans-serif; background:#0b1020; color:#e8eefc; display:flex; min-height:100vh; align-items:center; justify-content:center; margin:0; }}
    .card {{ padding:2rem 2.5rem; background:#141b2d; border:1px solid #26304a; border-radius:16px; text-align:center; }}
    h1 {{ margin:0 0 .5rem; color:#7cf7c5; }} p {{ color:#9fb0d0; }}
  </style>
</head>
<body>
  <div class="card">
    <h1>{name}</h1>
    <p>Your BODI HOSTING static site is live. Edit <code>index.html</code> to get started.</p>
  </div>
</body>
</html>
""", encoding="utf-8")
    elif runtime == "python":
        (pdir / "main.py").write_text(f'''import os
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = int(os.environ.get("PORT", "8080"))

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-type", "text/html")
        self.end_headers()
        self.wfile.write(b"""<html><body style='font-family:system-ui;background:#0b1020;color:#e8eefc;padding:40px'>
        <h1 style='color:#7cf7c5'>{name}</h1>
        <p>Python app running on BODI HOSTING.</p>
        <p>Edit <code>main.py</code> and restart the server.</p>
        </body></html>""")

if __name__ == "__main__":
    print(f"Serving on 0.0.0.0:{{PORT}}")
    HTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
''', encoding="utf-8")
        (pdir / "requirements.txt").write_text("# Add your dependencies here\n", encoding="utf-8")
    elif runtime in ("node", "javascript"):
        (pdir / "index.js").write_text(f'''const http = require('http');
const port = process.env.PORT || 8080;
const server = http.createServer((req, res) => {{
  res.writeHead(200, {{'Content-Type': 'text/html'}});
  res.end(`<html><body style="font-family:system-ui;background:#0b1020;color:#e8eefc;padding:40px">
    <h1 style="color:#7cf7c5">{name}</h1>
    <p>Node.js app running on BODI HOSTING.</p>
    <p>Edit <code>index.js</code> and restart the server.</p>
  </body></html>`);
}});
server.listen(port, '0.0.0.0', () => console.log('Server running on port ' + port));
''', encoding="utf-8")
        (pdir / "package.json").write_text('{\n  "name": "%s",\n  "version": "1.0.0",\n  "main": "index.js",\n  "scripts": {"start": "node index.js"}\n}\n' % slugify(name), encoding="utf-8")
    elif runtime == "php":
        (pdir / "index.php").write_text(f"""<?php
echo "<html><body style='font-family:system-ui;background:#0b1020;color:#e8eefc;padding:40px'>";
echo "<h1 style='color:#7cf7c5'>{name}</h1>";
echo "<p>PHP app running on BODI HOSTING.</p>";
echo "</body></html>";
""", encoding="utf-8")
    elif runtime == "bash":
        (pdir / "main.sh").write_text(f"""#!/usr/bin/env bash
echo "{name} running on BODI HOSTING"
echo "Listening on port $PORT"
# simple loop to keep process alive for demo
while true; do sleep 60; done
""", encoding="utf-8")
        os.chmod(pdir / "main.sh", 0o755)
    elif runtime == "c":
        (pdir / "main.c").write_text(r"""#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(void) {
    const char* port = getenv("PORT");
    printf("BODI HOSTING C runtime OK\n");
    printf("PORT=%s\n", port ? port : "(not set)");
    fflush(stdout);
    /* keep process alive so the panel can manage it */
    while (1) { sleep(60); }
    return 0;
}
""", encoding="utf-8")
    elif runtime == "cpp":
        (pdir / "main.cpp").write_text(r"""#include <iostream>
#include <cstdlib>
#include <chrono>
#include <thread>
#include <cstdio>

int main() {
    setvbuf(stdout, NULL, _IONBF, 0);
    const char* port = std::getenv("PORT");
    std::cout << "BODI HOSTING C++ runtime OK" << std::endl;
    std::cout << "PORT=" << (port ? port : "(not set)") << std::endl;
    while (true) { std::this_thread::sleep_for(std::chrono::seconds(60)); }
    return 0;
}
""", encoding="utf-8")
    elif runtime == "go":
        (pdir / "main.go").write_text(r"""package main

import (
    "fmt"
    "os"
    "time"
)

func main() {
    fmt.Println("BODI HOSTING Go runtime OK")
    fmt.Println("PORT=" + os.Getenv("PORT"))
    for {
        time.Sleep(60 * time.Second)
    }
}
""", encoding="utf-8")
        (pdir / "go.mod").write_text(f"module {slugify(name)}\n\ngo 1.22\n", encoding="utf-8")
    elif runtime == "ruby":
        (pdir / "main.rb").write_text(r"""port = ENV['PORT']
puts "BODI HOSTING Ruby runtime OK"
puts "PORT=#{port}"
STDOUT.flush
loop { sleep 60 }
""", encoding="utf-8")
    elif runtime == "perl":
        (pdir / "main.pl").write_text(r"""#!/usr/bin/env perl
use strict;
use warnings;
my $port = $ENV{PORT} || '';
print "BODI HOSTING Perl runtime OK\n";
print "PORT=$port\n";
$| = 1;
while (1) { sleep 60; }
""", encoding="utf-8")
        os.chmod(pdir / "main.pl", 0o755)
    elif runtime == "java":
        (pdir / "Main.java").write_text(r"""public class Main {
    public static void main(String[] args) throws Exception {
        String port = System.getenv("PORT");
        System.out.println("BODI HOSTING Java runtime OK");
        System.out.println("PORT=" + (port != null ? port : ""));
        while (true) { Thread.sleep(60000); }
    }
}
""", encoding="utf-8")
    elif runtime == "rust":
        src = pdir / "src"
        src.mkdir(parents=True, exist_ok=True)
        (src / "main.rs").write_text(r"""use std::{env, thread, time::Duration};
fn main() {
    let port = env::var("PORT").unwrap_or_default();
    println!("BODI HOSTING Rust runtime OK");
    println!("PORT={}", port);
    loop { thread::sleep(Duration::from_secs(60)); }
}
""", encoding="utf-8")
        (pdir / "Cargo.toml").write_text(f"""[package]
name = "{slugify(name).replace('-', '_')}"
version = "0.1.0"
edition = "2021"

[dependencies]
""", encoding="utf-8")
    elif runtime == "csharp":
        (pdir / "Program.cs").write_text(r"""using System;
using System.Threading;
class Program {
    static void Main() {
        var port = Environment.GetEnvironmentVariable("PORT");
        Console.WriteLine("BODI HOSTING C# runtime OK");
        Console.WriteLine("PORT=" + port);
        while (true) { Thread.Sleep(60000); }
    }
}
""", encoding="utf-8")
    else:
        (pdir / "README.txt").write_text(
            f"{name}\n\nRuntime: {runtime}\nThis project was created on BODI HOSTING.\n"
            f"Add your source files and configure the start command in Workspace/Settings.\n",
            encoding="utf-8"
        )


def get_project_owned(db: Session, project_id: int, user: User) -> Project:
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    if user.role != "admin" and p.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Not your project")
    return p


def get_env_dict(db: Session, project_id: int) -> dict:
    rows = db.query(EnvVar).filter(EnvVar.project_id == project_id).all()
    return {r.key: r.value for r in rows}


def log_activity(db: Session, user_id, project_id, action: str, detail: str = None):
    db.add(ActivityLog(user_id=user_id, project_id=project_id, action=action, detail=detail))
    db.commit()
