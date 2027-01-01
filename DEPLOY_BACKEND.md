# BODI Hosting - Backend deployment

## Upload
Upload the repository source archive for branch `update-support-contact` and extract it so the repository root contains both `backend/` and `frontend/`.

## Docker deployment (recommended)
- Build context: repository root
- Dockerfile path: `backend/Dockerfile`
- Container port: `8000`
- Persistent volume: mount a writable persistent volume at `/var/lib/bodi`

The Dockerfile builds the Vite frontend and runs the FastAPI application. Use one worker because the current runtime supervisor and PTY manager are process-local.

## Environment variables
Set these in the hosting panel (never commit secrets):
- `APP_ENV=production`
- `ADMIN_USERNAME=admin`
- `ADMIN_EMAIL=admin@bodi.hosting`
- `ADMIN_PASSWORD=<a unique strong password, at least 12 characters>`
- `SECRET_KEY=<a randomly generated secret of at least 48 characters>`
- `PUBLIC_BASE_URL=https://<your-backend-domain>`
- `CORS_ORIGINS=https://modirn-hosting.vercel.app`
- `STORAGE_ROOT=/var/lib/bodi/storage`
- `PROJECTS_ROOT=/var/lib/bodi/storage/projects`
- `UPLOADS_ROOT=/var/lib/bodi/storage/uploads`
- `LOGS_ROOT=/var/lib/bodi/storage/logs`
- `DATABASE_URL=sqlite:////var/lib/bodi/storage/bodi.db`

The first start provisions the admin only when no admin account exists. Later restarts do not reset or overwrite the admin password. The password is stored as a bcrypt hash. The admin bootstrap policy rejects passwords shorter than 12 characters or otherwise weak passwords.

## Health check
After deployment, open:
`https://<your-backend-domain>/api/health`

Expected response includes `"ok": true`.

## Vercel frontend
Set Vercel project environment variable:
`VITE_API_URL=https://<your-backend-domain>`
Then redeploy the frontend. The frontend uses the backend origin for both HTTP API and WebSocket connections.

## Important runtime requirements
This backend runs PTY subprocesses and a restart supervisor. The hosting plan must permit long-running Python processes, WebSockets, subprocess/PTY access, and persistent writable storage. A serverless-only plan is not suitable. SQLite is intended for a single instance with persistent storage; do not scale this service horizontally without migrating to a shared database and session/runtime architecture.
