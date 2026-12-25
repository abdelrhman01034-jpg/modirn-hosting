"""
Runtime manager for BODI HOSTING.

Supports two execution modes:
- process: runs projects as subprocesses in isolated project directories (works on Termux/bare metal)
- docker:  runs projects in Docker containers (recommended for production multi-tenant hosting)

The process mode provides real execution, logs, env injection, start/stop/restart, and resource monitoring.
Docker mode provides stronger isolation and is the recommended production mode; it requires Docker on the host.
"""
import os
import signal
import subprocess
import shlex
import time
import threading
import json
import shutil
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional, Dict, List, Tuple
from app.core.config import settings

# In-memory process table: project_id -> {proc, log_file, started_at}
_PROCS: Dict[int, dict] = {}
_LOCK = threading.Lock()


class _PidHandle:
    """Small Popen-compatible handle for processes adopted after an API restart."""

    def __init__(self, pid: int):
        self.pid = pid
        self._returncode = None

    def poll(self):
        if self._returncode is not None:
            return self._returncode
        try:
            os.kill(self.pid, 0)
            return None
        except ProcessLookupError:
            self._returncode = 0
            return self._returncode
        except PermissionError:
            return None
        except OSError:
            self._returncode = 0
            return self._returncode

    def terminate(self):
        os.kill(self.pid, signal.SIGTERM)

    def kill(self):
        os.kill(self.pid, signal.SIGKILL)

# ---------- Runtime definitions ----------
RUNTIMES = {
    "static": {
        "label": "Static HTML/CSS/JS",
        "detect": ["index.html"],
        "default_start": None,  # served by built-in static server
        "build": None,
        "package_manager": None,
    },
    "python": {
        "label": "Python",
        "detect": ["main.py", "app.py", "requirements.txt", "pyproject.toml"],
        "default_start": "python3 main.py",
        "build": "pip install -r requirements.txt" ,
        "package_manager": "pip",
        "install_cmd": "pip install {pkg}",
        "uninstall_cmd": "pip uninstall -y {pkg}",
        "deps_file": "requirements.txt",
    },
    "node": {
        "label": "Node.js",
        "detect": ["package.json", "index.js", "server.js"],
        "default_start": "node index.js",
        "build": "npm install",
        "package_manager": "npm",
        "install_cmd": "npm install {pkg}",
        "uninstall_cmd": "npm uninstall {pkg}",
        "deps_file": "package.json",
    },
    "javascript": {
        "label": "JavaScript (Node)",
        "detect": ["index.js"],
        "default_start": "node index.js",
        "build": None,
        "package_manager": "npm",
    },
    "typescript": {
        "label": "TypeScript",
        "detect": ["tsconfig.json"],
        "default_start": "npx ts-node src/index.ts",
        "build": "npm install && npx tsc",
        "package_manager": "npm",
    },
    "php": {
        "label": "PHP",
        "detect": ["index.php", "composer.json"],
        "default_start": "php -S 0.0.0.0:{port} -t .",
        "build": "composer install" ,
        "package_manager": "composer",
    },
    "java": {
        "label": "Java",
        "detect": ["pom.xml", "build.gradle", "Main.java"],
        "default_start": "java -jar target/app.jar",
        "build": "mvn package -DskipTests",
        "package_manager": "maven",
    },
    "c": {
        "label": "C",
        "detect": ["main.c", "Makefile"],
        "default_start": "if [ ! -x ./main ]; then cc -O2 -o main main.c; fi; ./main",
        "build": "cc -O2 -o main main.c",
        "package_manager": None,
    },
    "cpp": {
        "label": "C++",
        "detect": ["main.cpp", "CMakeLists.txt"],
        "default_start": "if [ ! -x ./main ]; then c++ -O2 -std=c++17 -o main main.cpp; fi; ./main",
        "build": "c++ -O2 -std=c++17 -o main main.cpp",
        "package_manager": None,
    },
    "csharp": {
        "label": "C# (.NET)",
        "detect": ["Program.cs", "*.csproj"],
        "default_start": "dotnet run",
        "build": "dotnet build",
        "package_manager": "dotnet",
    },
    "go": {
        "label": "Go",
        "detect": ["go.mod", "main.go"],
        "default_start": "go run main.go",
        "build": "go build -o app .",
        "package_manager": "go",
    },
    "rust": {
        "label": "Rust",
        "detect": ["Cargo.toml"],
        "default_start": "cargo run",
        "build": "cargo build --release",
        "package_manager": "cargo",
    },
    "ruby": {
        "label": "Ruby",
        "detect": ["Gemfile", "app.rb", "main.rb"],
        "default_start": "ruby main.rb",
        "build": "bundle install",
        "package_manager": "bundler",
    },
    "perl": {
        "label": "Perl",
        "detect": ["main.pl", "app.pl"],
        "default_start": "perl main.pl",
        "build": None,
        "package_manager": None,
    },
    "bash": {
        "label": "Bash",
        "detect": ["start.sh", "main.sh"],
        "default_start": "bash main.sh",
        "build": None,
        "package_manager": None,
    },
}


def _runtime_available(key: str) -> (bool, str):
    """Return (available, reason)."""
    def has(*names):
        return any(shutil.which(n) for n in names)

    if key == "static":
        return (has("python3", "python"), "" if has("python3","python") else "Python is required for static serving")
    if key == "python":
        ok = has("python3", "python")
        return (ok, "" if ok else "python3 is not installed on this host")
    if key in ("node", "javascript"):
        ok = has("node")
        return (ok, "" if ok else "Node.js is not installed on this host")
    if key == "typescript":
        ok = has("node") and has("npx")
        if ok: return (True, "")
        if not has("node"): return (False, "Node.js is not installed on this host")
        return (False, "npx is not installed on this host")
    if key == "php":
        ok = has("php")
        return (ok, "" if ok else "PHP is not installed on this host")
    if key == "java":
        ok = has("java") and (has("javac") or has("mvn") or has("gradle"))
        if has("java") and not (has("javac") or has("mvn") or has("gradle")):
            return (False, "Java runtime found but no compiler/build tool (javac/maven/gradle) installed")
        return (ok, "" if ok else "Java (JDK) is not installed on this host")
    if key == "c":
        ok = has("gcc", "clang", "cc")
        return (ok, "" if ok else "No C compiler found (gcc/clang/cc)")
    if key == "cpp":
        ok = has("g++", "clang++", "c++")
        return (ok, "" if ok else "No C++ compiler found (g++/clang++/c++)")
    if key == "csharp":
        ok = has("dotnet")
        return (ok, "" if ok else ".NET SDK (dotnet) is not installed on this host")
    if key == "go":
        ok = has("go")
        return (ok, "" if ok else "Go is not installed on this host")
    if key == "rust":
        ok = has("cargo") or has("rustc")
        return (ok, "" if ok else "Rust (cargo/rustc) is not installed on this host")
    if key == "ruby":
        ok = has("ruby")
        return (ok, "" if ok else "Ruby is not installed on this host")
    if key == "perl":
        ok = has("perl")
        return (ok, "" if ok else "Perl is not installed on this host")
    if key == "bash":
        ok = has("bash")
        return (ok, "" if ok else "Bash is not installed on this host")
    return (False, "Runtime not supported on this host")


def list_runtimes() -> List[dict]:
    out = []
    for key, meta in RUNTIMES.items():
        available, reason = _runtime_available(key)
        out.append({
            "id": key,
            "label": meta["label"],
            "available": available,
            "reason": reason,
            "default_start": meta.get("default_start"),
            "build": meta.get("build"),
            "package_manager": meta.get("package_manager"),
        })
    return out


def project_dir(project_id: int) -> Path:
    p = Path(settings.PROJECTS_ROOT) / f"project_{project_id}"
    p.mkdir(parents=True, exist_ok=True)
    return p


def log_path(project_id: int) -> Path:
    logs = Path(settings.LOGS_ROOT)
    logs.mkdir(parents=True, exist_ok=True)
    return logs / f"project_{project_id}.log"


def read_log(project_id: int, tail: int = 400) -> str:
    lp = log_path(project_id)
    if not lp.exists():
        return ""
    try:
        lines = lp.read_text(errors="ignore").splitlines()
        return "\n".join(lines[-tail:])
    except Exception:
        return ""


def append_log(project_id: int, text: str):
    lp = log_path(project_id)
    lp.parent.mkdir(parents=True, exist_ok=True)
    with lp.open("a", encoding="utf-8", errors="ignore") as f:
        f.write(text)
        if not text.endswith("\n"):
            f.write("\n")


def detect_runtime(workdir: Path) -> str:
    names = {p.name.lower() for p in workdir.iterdir()} if workdir.exists() else set()
    for key, meta in RUNTIMES.items():
        for pat in meta.get("detect", []):
            if pat.startswith("*"):
                if any(n.endswith(pat[1:]) for n in names):
                    return key
            elif pat.lower() in names:
                return key
    return "static"


def resolve_start_command(project, env: dict) -> Optional[List[str]]:
    """Return argv list for starting the project, or None for static serving."""
    runtime = (project.runtime or "static").lower()
    cmd = (project.start_command or "").strip()
    meta = RUNTIMES.get(runtime, RUNTIMES["static"])

    if runtime == "static":
        # serve static files via python http.server on assigned port
        port = project.port or 0
        return ["python3", "-m", "http.server", str(port), "--bind", "0.0.0.0"]

    if not cmd:
        cmd = meta.get("default_start") or ""
    if not cmd:
        return None

    # replace {port} placeholder
    cmd = cmd.replace("{port}", str(project.port or 8080))
    return ["bash", "-lc", cmd]


def _build_env(project, extra_env: Dict[str, str]) -> dict:
    env = os.environ.copy()
    env["PORT"] = str(project.port or 8080)
    env["BODI_PROJECT_ID"] = str(project.id)
    env["BODI_PROJECT_NAME"] = project.name
    # sanitize: only string values
    for k, v in (extra_env or {}).items():
        if isinstance(k, str):
            env[k] = str(v)
    return env


def is_running(project_id: int) -> Tuple[bool, Optional[int]]:
    with _LOCK:
        entry = _PROCS.get(project_id)
    if not entry:
        # docker mode: check container state
        if settings.RUNTIME_MODE == "docker" and _docker_available():
            try:
                name = f"bodi_proj_{project_id}"
                r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", name], capture_output=True, text=True, timeout=5)
                if r.returncode == 0 and r.stdout.strip() == "true":
                    return True, None
            except Exception:
                pass
        return False, None
    # docker pseudo-entry
    if entry.get("mode") == "docker":
        name = entry.get("container") or f"bodi_proj_{project_id}"
        try:
            r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", name], capture_output=True, text=True, timeout=5)
            if r.returncode == 0 and r.stdout.strip() == "true":
                return True, None
        except Exception:
            pass
        return False, None
    proc: subprocess.Popen = entry.get("proc")
    if proc is None:
        return False, None
    rc = proc.poll()
    if rc is None:
        return True, proc.pid
    return False, None


def start_project(project, env_vars: Dict[str, str]) -> dict:
    if settings.RUNTIME_MODE == "docker":
        return _start_docker(project, env_vars)

    running, pid = is_running(project.id)
    if running:
        return {"ok": True, "status": "running", "pid": pid, "message": "Already running"}

    workdir = project_dir(project.id)
    # resolve working dir
    wd = workdir / (project.working_dir or ".")
    wd = wd.resolve()
    # safety: must stay inside project dir
    if not str(wd).startswith(str(workdir.resolve())):
        wd = workdir
    wd.mkdir(parents=True, exist_ok=True)

    argv = resolve_start_command(project, env_vars)
    if not argv:
        return {"ok": False, "status": "error", "message": "No start command configured for this runtime"}

    env = _build_env(project, env_vars)
    lp = log_path(project.id)
    lp.parent.mkdir(parents=True, exist_ok=True)
    logf = lp.open("a", encoding="utf-8", errors="ignore")
    logf.write(f"\n=== START {datetime.now(timezone.utc).isoformat()} ===\n")
    logf.write(f"$ {' '.join(argv)}\n")
    logf.flush()

    try:
        proc = subprocess.Popen(
            argv,
            cwd=str(wd),
            env=env,
            stdout=logf,
            stderr=subprocess.STDOUT,
            start_new_session=True,  # own process group for clean kill
        )
    except Exception as e:
        logf.write(f"START ERROR: {e}\n")
        logf.close()
        return {"ok": False, "status": "error", "message": str(e)}

    with _LOCK:
        _PROCS[project.id] = {
            "proc": proc,
            "logf": logf,
            "started_at": time.time(),
            "mode": "process",
        }
    return {"ok": True, "status": "running", "pid": proc.pid, "message": "Started"}


def stop_project(project_id: int, timeout: float = 5.0) -> dict:
    with _LOCK:
        entry = _PROCS.get(project_id)
    if not entry:
        # maybe docker container exists without in-memory entry
        if settings.RUNTIME_MODE == "docker" and _docker_available():
            try:
                name = f"bodi_proj_{project_id}"
                r = subprocess.run(["docker", "rm", "-f", name], capture_output=True, text=True, timeout=10)
                if r.returncode == 0:
                    append_log(project_id, f"=== DOCKER STOP {datetime.now(timezone.utc).isoformat()} ===")
            except Exception:
                pass
        return {"ok": True, "status": "stopped", "message": "Not running"}
    if entry.get("mode") == "docker":
        return docker_stop(project_id)

    proc: subprocess.Popen = entry["proc"]
    if proc.poll() is not None:
        _cleanup_entry(project_id)
        return {"ok": True, "status": "stopped", "message": "Already stopped"}

    try:
        # kill process group
        os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
    except Exception:
        try:
            proc.terminate()
        except Exception:
            pass
    # wait
    t0 = time.time()
    while time.time() - t0 < timeout:
        if proc.poll() is not None:
            break
        time.sleep(0.2)
    if proc.poll() is None:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
    _cleanup_entry(project_id)
    append_log(project_id, f"=== STOP {datetime.now(timezone.utc).isoformat()} ===")
    return {"ok": True, "status": "stopped", "message": "Stopped"}


def _cleanup_entry(project_id: int):
    with _LOCK:
        entry = _PROCS.pop(project_id, None)
    if entry:
        try:
            entry["logf"].flush()
            entry["logf"].close()
        except Exception:
            pass


def adopt_process(project_id: int, pid: int) -> bool:
    """Adopt a still-running child process after the API server restarts.

    Returns True when the pid belongs to a live process that has been added to
    the in-memory process table. This keeps already-running apps alive instead
    of launching a duplicate instance.
    """
    if not pid or pid <= 0:
        return False
    handle = _PidHandle(pid)
    if handle.poll() is not None:
        return False
    with _LOCK:
        if project_id in _PROCS:
            return True
    logf = log_path(project_id)
    logf.parent.mkdir(parents=True, exist_ok=True)
    fh = logf.open("a", encoding="utf-8", errors="ignore")
    fh.write(f"\n=== ADOPT {datetime.now(timezone.utc).isoformat()} pid={pid} ===\n")
    fh.flush()
    with _LOCK:
        if project_id in _PROCS:
            try:
                fh.close()
            except Exception:
                pass
            return True
        _PROCS[project_id] = {
            "proc": handle,
            "logf": fh,
            "started_at": time.time(),
            "mode": "process",
        }
    return True


def restart_project(project, env_vars: Dict[str, str]) -> dict:
    stop_project(project.id)
    return start_project(project, env_vars)


def project_status(project_id: int) -> dict:
    running, pid = is_running(project_id)
    return {"running": running, "pid": pid}


def get_stats(project_id: int) -> dict:
    """Return CPU/RAM stats for the running process. Best-effort using psutil/proc."""
    running, pid = is_running(project_id)
    stats = {
        "running": running,
        "pid": pid,
        "cpu_percent": 0.0,
        "memory_mb": 0.0,
        "memory_percent": 0.0,
        "threads": 0,
        "uptime_seconds": 0,
    }
    if not running or not pid:
        return stats

    # uptime
    with _LOCK:
        entry = _PROCS.get(project_id)
    if entry:
        stats["uptime_seconds"] = int(time.time() - entry.get("started_at", time.time()))

    # try psutil
    try:
        import psutil
        p = psutil.Process(pid)
        # include children
        procs = [p] + p.children(recursive=True)
        cpu = 0.0
        mem = 0.0
        threads = 0
        for pr in procs:
            try:
                cpu += pr.cpu_percent(interval=0.05)
                mem += pr.memory_info().rss
                threads += pr.num_threads()
            except Exception:
                pass
        stats["cpu_percent"] = round(cpu, 2)
        stats["memory_mb"] = round(mem / (1024 * 1024), 2)
        total = psutil.virtual_memory().total
        stats["memory_percent"] = round((mem / total) * 100, 2) if total else 0
        stats["threads"] = threads
        return stats
    except Exception:
        pass

    # fallback: /proc
    try:
        # memory from /proc/<pid>/statm
        with open(f"/proc/{pid}/statm") as f:
            parts = f.read().split()
            rss_pages = int(parts[1])
        page_size = os.sysconf("SC_PAGE_SIZE")
        mem = rss_pages * page_size
        stats["memory_mb"] = round(mem / (1024 * 1024), 2)
    except Exception:
        pass
    return stats


# ---------- Docker mode (production) ----------
def _docker_available() -> bool:
    return shutil.which("docker") is not None

def _start_docker(project, env_vars: Dict[str, str]) -> dict:
    if not _docker_available():
        return {"ok": False, "status": "error", "message": "Docker is not available on this host. Set RUNTIME_MODE=process or install Docker."}
    workdir = project_dir(project.id)
    name = f"bodi_proj_{project.id}"
    # stop existing
    subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # build env args
    env_args = []
    for k, v in (env_vars or {}).items():
        env_args += ["-e", f"{k}={v}"]
    env_args += ["-e", f"PORT={project.port or 8080}"]
    # choose image based on runtime
    image_map = {
        "python": "python:3.12-slim",
        "node": "node:20-slim",
        "javascript": "node:20-slim",
        "typescript": "node:20-slim",
        "php": "php:8.2-cli",
        "java": "eclipse-temurin:21-jdk",
        "go": "golang:1.22",
        "rust": "rust:1.77-slim",
        "ruby": "ruby:3.3-slim",
        "static": "python:3.12-slim",
        "bash": "debian:stable-slim",
    }
    image = image_map.get((project.runtime or "static").lower(), "debian:stable-slim")
    cmd = (project.start_command or "").strip()
    if not cmd:
        meta = RUNTIMES.get((project.runtime or "static").lower(), {})
        cmd = meta.get("default_start") or "sleep infinity"
    cmd = cmd.replace("{port}", str(project.port or 8080))
    # for static use python server
    if (project.runtime or "static").lower() == "static":
        cmd = f"python -m http.server {project.port or 8080} --bind 0.0.0.0"

    docker_cmd = [
        "docker", "run", "-d",
        "--name", name,
        "--restart", "unless-stopped" if project.auto_restart else "no",
        "--memory", f"{project.max_ram_mb}m",
        "--cpus", str(max(0.1, project.max_cpu_percent / 100.0)),
        "-p", f"{project.port}:{project.port}",
        "-v", f"{workdir.resolve()}:/app",
        "-w", "/app",
    ] + env_args + [image, "bash", "-lc", cmd]

    append_log(project.id, f"\n=== DOCKER START {datetime.now(timezone.utc).isoformat()} ===\n$ {' '.join(docker_cmd)}\n")
    r = subprocess.run(docker_cmd, capture_output=True, text=True)
    if r.returncode != 0:
        append_log(project.id, f"DOCKER ERROR: {r.stderr}\n")
        return {"ok": False, "status": "error", "message": r.stderr.strip() or "Docker start failed"}
    cid = r.stdout.strip()
    append_log(project.id, f"Container: {cid}\n")
    # track as a pseudo-entry (no Popen) - we poll docker
    with _LOCK:
        _PROCS[project.id] = {"proc": None, "logf": None, "started_at": time.time(), "mode": "docker", "container": name}
    return {"ok": True, "status": "running", "pid": None, "container": cid, "message": "Started in Docker"}


def docker_stop(project_id: int) -> dict:
    name = f"bodi_proj_{project_id}"
    subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with _LOCK:
        _PROCS.pop(project_id, None)
    append_log(project_id, f"=== DOCKER STOP {datetime.now(timezone.utc).isoformat()} ===")
    return {"ok": True, "status": "stopped"}
