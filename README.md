# BODI HOSTING

A real, working hosting control panel — not a static template. BODI HOSTING gives every user a dashboard, isolated project servers, a live WebSocket terminal, a file manager, an environment secret manager, package management, public deployments, custom domains, and a backend-enforced admin console.

---

## 1. What is included

| Area | Features |
|------|----------|
| **Dashboard** | Real stats from the database and host, server list, quick actions, resource quotas |
| **Auth** | Registration, login, bcrypt password hashing, JWT sessions stored in DB, logout/revocation, role-based access control |
| **Servers** | Create/start/stop/restart/delete, real process supervision, uptime, CPU/RAM/disk metrics, live status reconciliation, crash detection |
| **Runtimes** | Modular adapters for Python, Node.js, JavaScript, TypeScript, PHP, Java, C, C++, C#, Go, Rust, Ruby, Perl, Bash and static HTML/CSS/JS. Availability is detected from the host — unsupported runtimes are shown as unavailable, never faked. |
| **Terminal** | Real PTY-backed interactive shell over WebSocket, inside the project directory, command history (shell built-in), clear, resize, stop foreground process, works on mobile |
| **Files** | Browse, create, rename, delete, edit, upload (multiple + drag & drop), download, ZIP create/extract, search, permissions display, breadcrumbs, auto-save editor with undo/redo |
| **Environment** | Per-project variables with masked secrets, add/edit/delete, restart-to-apply notice, secrets never returned in plain text by default |
| **Packages** | Detects package manager, install/remove packages, install from requirements.txt / package.json / composer.json / Gemfile / go.mod, whitelisted build commands, logs |
| **Deployments** | Real deployment records and logs, generated public URLs, static site serving, backend app port assignment, proxy guidance |
| **Domains** | Add/remove custom domains per project, verification and SSL status fields, DNS/proxy instructions |
| **Admin** | `/admin` protected by backend role checks: users, quotas, suspend/delete, all servers, start/stop, system resource usage, activity/audit logs |
| **Persistence** | SQLite by default; PostgreSQL supported via `DATABASE_URL`. Migrations via Alembic. Backup script included. |
| **Security** | Path traversal protection, ZIP-slip protection, upload size limits, command allowlists, session revocation, audit logging, isolated per-project directories, optional Docker containers with CPU/RAM limits |

---

## 2. Architecture

```
bodi-hosting/
├── backend/                  FastAPI REST API + WebSocket terminal
│   ├── app/
│   │   ├── api/              auth, projects, files, env, packages, terminal, deploy, admin
│   │   ├── core/             config, security
│   │   ├── models/           SQLAlchemy models (users, sessions, projects, env, domains, deployments, logs)
│   │   ├── runtime/          modular runtime adapters + process/Docker execution engine
│   │   ├── services/         business logic
│   │   └── main.py           app entrypoint
│   ├── alembic/              database migrations
│   └── requirements.txt
├── frontend/                 React 18 + TypeScript + Tailwind CSS + Vite
│   └── src/
│       ├── components/       layout and shared UI
│       ├── lib/              API client, auth context, toast context
│       └── pages/            all dashboard pages + server tabs
├── deploy/                   Caddy / Nginx reverse proxy configs
├── scripts/                  startup, backup and migration scripts
├── storage/                  persistent project files, uploads, logs (gitignored)
├── docker-compose.yml        full production stack
├── .env.example              all configuration options
└── README.md
```

### Execution modes

- **`RUNTIME_MODE=process`** (default): user projects run as subprocesses inside their own project directories with injected environment variables, isolated working directories, per-project logs, and clean process-group termination. Works on VPS, bare metal, and Termux/Android.
- **`RUNTIME_MODE=docker`**: each project runs in its own Docker container with CPU and memory limits. **Requires Docker on the host.** Recommended for production multi-tenant deployments. When Docker is unavailable the API returns a real error — it never pretends a container started.

> **Important:** BODI HOSTING does not expose the Docker socket to ordinary users. For untrusted multi-tenant hosting, run an external worker service with its own Docker daemon and a restricted API — see the security notes below.

---

## 3. Quick start (local development)

### Backend

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate     # optional but recommended
pip install -r requirements.txt
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The API is now at `http://localhost:8000`, interactive docs at `http://localhost:8000/docs`.

Before the first start, edit `backend/app/admin_config.py` and replace the placeholder `ADMIN_PASSWORD` with your own strong password (12+ characters, maximum 72 UTF-8 bytes). Keep that file private and never commit a real password. At first startup, BODI creates the first Super Admin and stores only a bcrypt hash; later restarts do not overwrite it. To reset the password later, run `python3 scripts/setup_admin.py --reset`. Sign in at `/login` with the password only.

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Vite proxies `/api`, `/ws`, and `/apps` to the backend at port 8000.

### Production frontend build

```bash
cd frontend
npm run build      # outputs frontend/dist/
```

The backend automatically serves `frontend/dist/` (SPA fallback included) when that directory exists, so a single process can serve the whole platform.

---

## 4. Production deployment (Docker Compose)

1. Copy the example config:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env`: set `PUBLIC_BASE_URL` to your real domain, set `POSTGRES_PASSWORD`, and choose `RUNTIME_MODE`. Do not put an admin password in `.env`.
3. Edit `deploy/Caddyfile` and replace `hosting.yourdomain.com` with your domain.
4. Build and start:
   ```bash
   docker compose up -d --build
   ```
5. Run migrations:
   ```bash
   docker compose exec bodi alembic upgrade head
   ```
6. Create the first Super Admin once (hidden password prompt, bcrypt hash):
   ```bash
   docker compose exec bodi python -m app.cli.setup_admin
   ```
7. Open `https://hosting.yourdomain.com/login` and sign in with the admin password only.

Caddy provisions HTTPS certificates automatically. If you prefer Nginx, use `deploy/nginx.conf.example` with Certbot.

### Persistent volumes

- `bodi_data` → `/var/lib/bodi` (project files, uploads, logs, SQLite DB if used)
- `pg_data` → PostgreSQL data directory
- `caddy_data` / `caddy_config` → certificates and Caddy state

Back these volumes up regularly with `scripts/backup.sh`.

---

## 5. Database migrations and backups

The app auto-creates tables on first start (`Base.metadata.create_all`) which is ideal for quick installs. For schema changes, Alembic is configured:

```bash
cd backend
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

Backup (SQLite or the storage tree):

```bash
./scripts/backup.sh
```

Backups are written to `storage/backups/` with timestamps. Restore by stopping the app, replacing the DB/storage files, and restarting.

---

## 6. Runtime system

Each runtime adapter in `backend/app/runtime/manager.py` defines:

- detection patterns (entry files / manifests)
- a default start command
- an optional build command
- a package manager and install/uninstall command templates

`GET /api/projects/runtimes` reports which runtimes are actually available on the host (checked via `shutil.which`). The UI disables unavailable runtimes. To add a new language, add one entry to `RUNTIMES` and, if needed, an image mapping for Docker mode — no other code changes are required.

Start commands support a `{port}` placeholder and the `PORT` environment variable is always injected.

---

## 7. Security model

- Passwords are hashed with bcrypt; JWT sessions have a DB-backed `jti` that can be revoked on logout.
- Admin endpoints use a `require_admin` dependency — authorization is enforced on the server, not just hidden in the UI.
- All file paths are resolved and checked to remain inside the project directory (path traversal protection). ZIP extraction is checked for zip-slip.
- Uploads are size-limited and streamed to disk.
- The packages "run command" endpoint uses an allowlist; arbitrary shell access is intentionally limited to the terminal, which runs in the project directory under the project's user context.
- Environment secrets are masked in API responses by default. They are injected into the process environment at start time and are not written to logs.
- In Docker mode, containers run with `--memory` and `--cpus` limits, no privileged flag, and no Docker socket mount.
- Every significant action writes an activity log and/or audit log entry.

### Infrastructure requirements and limits

- **Runtimes depend on host tooling.** Install `python3`, `node`, `php`, `java`, `go`, `rustc/cargo`, etc. on the worker host to make those runtimes available. The platform never claims a runtime works when its binary is missing.
- **Docker-in-Docker is not required** for `RUNTIME_MODE=process`. For `RUNTIME_MODE=docker` the host must provide a Docker daemon. If your hosting provider does not support privileged containers or Docker-in-Docker, either use process mode or deploy a separate external worker with Docker and expose only the controlled execution API to the control panel.
- **Multi-tenant isolation:** process mode isolates by filesystem directories and process groups, not by OS users. For mutually untrusted customers, use Docker mode or external workers, and run each worker under a distinct low-privilege OS account. Do not mount the Docker socket into the control panel for untrusted users.
- **Public access:** generated URLs use `PUBLIC_BASE_URL`. Set it to your real domain. Static sites are served directly; backend apps need a reverse-proxy rule forwarding the hostname to the app's assigned port (examples in `deploy/`).
- **HTTPS:** terminate TLS at Caddy/Nginx (Let's Encrypt). Do not rely on localhost URLs in production.

---

## 8. API overview

All endpoints are under `/api` (docs at `/docs`):

- `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `GET /api/auth/me`
- `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/{id}`
- `POST /api/projects/{id}/start|stop|restart`, `GET .../status|stats|logs|detect`
- `GET/POST/PUT/DELETE /api/projects/{id}/env`
- `GET/POST /api/projects/{id}/files...` (list, read, write, mkdir, create, rename, delete, upload, download, zip, unzip)
- `GET/POST/DELETE /api/projects/{id}/packages...`
- `GET/POST /api/projects/{id}/deployments|deploy`, `GET/POST/DELETE /api/projects/{id}/domains`
- `WS /ws/terminal/{project_id}?token=...`
- `/api/admin/...` (admin role required)
- `GET /api/health` (health check, used by Docker)

---

## 9. Testing

A smoke test script exercises registration, login, project creation, file operations, environment variables, start/stop, deployment and public access:

```bash
./scripts/smoke_test.sh
```

Manual verification performed during development:
- Health endpoint returns 200.
- Admin login returns a JWT and sets an HttpOnly cookie.
- Create static project → scaffolded `index.html` exists.
- Start → process PID assigned; status reports running; stats return real memory usage.
- File write → public URL serves updated content.
- Env add → secret value is masked in the API response.
- Deploy → deployment record created with logs and public URL.
- Admin stats → real CPU/RAM/disk numbers from the host.
- Non-admin users receive 403 on `/api/admin/*`.

---

## 10. Development notes

- The backend uses Pydantic v1 for maximum portability (pure-Python wheels across platforms, including Termux/Android where pydantic-core wheels are unavailable).
- On Android/Termux, install `python-bcrypt` and `python-psutil` via `pkg`; the app falls back to `/proc` for metrics when psutil cannot access procfs.
- Keep runtime code modular: everything backend-facing lives under `app/runtime/` and `app/services/`.
- Frontend uses a single API client (`frontend/src/lib/api.ts`) with bearer token + cookie support.
