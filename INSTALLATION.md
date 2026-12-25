# BODI HOSTING Installation Guide

## Quick Installation (Docker Compose)

```bash
# 1. Clone or copy the project
git clone <repository-url> bodi-hosting
cd bodi-hosting

# 2. Copy example environment file and edit
cp .env.example .env

# 3. Edit .env with your configuration
#   - Set a strong SECRET_KEY
#   - Set PUBLIC_BASE_URL to your domain
#   - Do NOT put an admin password in .env
#   - Set POSTGRES_PASSWORD if using PostgreSQL
#   - Choose RUNTIME_MODE (process | docker)

# 4. Start the stack
docker compose up -d --build

# 5. Run database migrations
docker compose exec bodi alembic upgrade head

# 6. Create the first Super Admin once (hidden password prompt, bcrypt hash)
docker compose exec bodi python -m app.cli.setup_admin

# 7. Open your browser at /login and sign in with the password only
```

## Manual Installation (Without Docker)

### Backend Installation

```bash
# 1. Install Python dependencies
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Environment configuration
cp .env.example .env
# Edit .env:
#   - SECRET_KEY: generate a long random secret
#   - DATABASE_URL: sqlite:///./bodi.db (default) or mysql://user:pass@host/db
#   - RUNTIME_MODE: process (default) or docker
#   - Never store an admin password in .env; use scripts/setup_admin.py

# 3. Initialize the database
python -c "from app.core.config import settings; from app.models.db import engine, SessionLocal from sqlalchemy import create_text; Base.metadata.create_all(bind=engine)"
# Or simply start the app - tables are created on startup

# 4. Start the backend
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### Frontend Installation

```bash
# 1. Install Node.js dependencies
cd frontend
npm install

# 2. Build the frontend
npm run build

# 3. The backend will automatically serve the built files
#    when frontend/dist/ exists
```

### Create the First Super Admin (secure one-time setup)

There is no default/hardcoded admin password and no public admin signup. Run the CLI once from the repository root **before or while the backend is running**:

```bash
cd ~/bodi-hosting
python3 scripts/setup_admin.py
```

- It prompts for the password twice with hidden input.
- Password policy: at least 12 characters, letters + numbers, plus a symbol or mixed case.
- Stored only as a bcrypt hash; the plaintext is never written to `.env`, source, or logs.
- If any admin already exists, the script exits without changing any user.
- The new account has `role="admin"` with full Super Admin quotas; authorization is enforced server-side by `require_admin`.

To change the **existing** Super Admin password later (before publishing, for example), run:

```bash
cd ~/bodi-hosting
python3 scripts/setup_admin.py --reset
```

This updates only the existing Super Admin, stores only a bcrypt hash, revokes that admin's old sessions, writes an audit log entry, and never creates a new admin or modifies other users/projects/subscriptions.

### Termux / Android quick steps

```bash
cd ~/bodi-hosting
python3 -m pip install -r backend/requirements.txt
python3 scripts/setup_admin.py       # first time only; type your own strong password
bash scripts/start.sh                # serves backend + frontend on port 8000
```

Open `http://127.0.0.1:8000/login` (or `http://<device-ip>:8000/login`) and enter only the password.

### Start the Complete System

```bash
# Using the provided startup script
cd bodi-hosting
bash scripts/start.sh
```

## Post-Installation

1. **Create the first Super Admin** once with `python3 scripts/setup_admin.py` (no default password)
2. **Log in at `/login`** with the password only; the admin area is at `/admin`
3. **Set up your first user**: create one from the admin panel or via the normal user registration API
4. **Configure storage**: Ensure `storage/` directory is writable by the process
5. **Set up backups**: Use `scripts/backup.sh` and schedule it via cron

## Production Checklist

- [ ] Create the first Super Admin with `scripts/setup_admin.py` (never store its password in `.env` or code)
- [ ] Set PUBLIC_BASE_URL to your real domain
- [ ] Configure HTTPS (Caddy or Nginx with Let's Encrypt)
- [ ] Set up regular database backups
- [ ] Configure runtime mode (process for simplicity, docker for multi-tenancy)
- [ ] Verify SSL certificate is valid
- [ ] Test all critical paths (register, create project, start terminal)
- [ ] Review logs for errors