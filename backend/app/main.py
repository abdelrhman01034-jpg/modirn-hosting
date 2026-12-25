import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pathlib import Path

from app.core.config import settings
from app.models.db import Base, engine, SessionLocal
import app.models  # register every SQLAlchemy model before create_all()
from app.core.admin_file_setup import provision_admin_from_file

# Import routers
from app.api.auth import router as auth_router
from app.api.projects import router as projects_router
from app.api.env import router as env_router
from app.api.files import router as files_router
from app.api.terminal import router as terminal_router
from app.api.admin import router as admin_router
from app.api.store import router as store_router
from app.api.deploy import router as deploy_router
from app.api.daily import router as daily_router
from app.api.packages import router as packages_router
from app.workers.restart import start_supervisor, stop_supervisor



@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables
    Base.metadata.create_all(bind=engine)
    provision_admin_from_file()
    print(f"[BODI] Storage: {settings.STORAGE_ROOT}")
    print(f"[BODI] Runtime mode: {settings.RUNTIME_MODE}")
    start_supervisor()
    yield
    stop_supervisor()


app = FastAPI(title=settings.APP_NAME, lifespan=lifespan)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API routers
app.include_router(auth_router)
app.include_router(projects_router)
app.include_router(env_router)
app.include_router(files_router)
app.include_router(terminal_router)
app.include_router(admin_router)
app.include_router(deploy_router)
app.include_router(daily_router)
app.include_router(store_router)
app.include_router(packages_router)


@app.get("/api/health")
def health():
    return {"ok": True, "name": settings.APP_NAME, "env": settings.APP_ENV}


# Serve frontend build if present
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST / "assets")), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        # don't intercept api/ws/apps
        if full_path.startswith("api") or full_path.startswith("ws") or full_path.startswith("apps"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        file_path = FRONTEND_DIST / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(str(file_path))
        index = FRONTEND_DIST / "index.html"
        if index.exists():
            return FileResponse(str(index))
        return JSONResponse({"detail": "Frontend not built"}, status_code=404)
else:
    @app.get("/")
    def root():
        return {
            "name": settings.APP_NAME,
            "message": "Backend is running. Build the frontend or run the Vite dev server.",
            "docs": "/docs",
            "health": "/api/health"
        }
