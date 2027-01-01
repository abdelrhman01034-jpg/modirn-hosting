"""Application configuration.

Loads settings from environment variables (and an optional .env file) without
requiring pydantic-settings, so the platform runs on hosts where pydantic-core
wheels are unavailable (e.g. Termux/Android).
"""
from pathlib import Path
import os
import secrets

BASE_DIR = Path(__file__).resolve().parents[3]  # bodi-hosting/
DEFAULT_STORAGE = BASE_DIR / "storage"


def _load_dotenv(path: Path):
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip()
        if v[:1] not in ('"', "'") and " #" in v:
            v = v.split(" #", 1)[0].rstrip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


# prefer a .env next to backend/, then project root
for _env in (BASE_DIR / "backend" / ".env", BASE_DIR / ".env"):
    _load_dotenv(_env)


def _env(name: str, default, cast=str):
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        return cast(raw)
    except Exception:
        return default


def _persistent_secret_key() -> str:
    configured = os.environ.get("SECRET_KEY", "").strip()
    if configured and configured not in {"change-me", "change-me-to-a-long-random-secret", "change-me-in-production-use-a-long-random-secret"}:
        return configured
    storage_root = Path(os.environ.get("STORAGE_ROOT", str(DEFAULT_STORAGE))).expanduser()
    storage_root.mkdir(parents=True, exist_ok=True)
    key_file = storage_root / ".bodi_secret_key"
    try:
        if key_file.exists():
            value = key_file.read_text(encoding="utf-8").strip()
            if len(value) >= 40:
                return value
        value = secrets.token_urlsafe(48)
        key_file.write_text(value, encoding="utf-8")
        try:
            key_file.chmod(0o600)
        except OSError:
            pass
        return value
    except OSError as exc:
        raise RuntimeError("Cannot create/read persistent signing key. Configure SECRET_KEY or writable STORAGE_ROOT.") from exc


class Settings:
    APP_NAME: str = _env("APP_NAME", "BODI HOSTING")
    APP_ENV: str = _env("APP_ENV", "development")
    SECRET_KEY: str = _persistent_secret_key()
    JWT_ALGORITHM: str = _env("JWT_ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = _env("ACCESS_TOKEN_EXPIRE_MINUTES", 60 * 24, int)
    DATABASE_URL: str = _env("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'backend' / 'bodi.db').as_posix()}")
    STORAGE_ROOT: str = _env("STORAGE_ROOT", str(DEFAULT_STORAGE))
    PROJECTS_ROOT: str = _env("PROJECTS_ROOT", str(DEFAULT_STORAGE / "projects"))
    UPLOADS_ROOT: str = _env("UPLOADS_ROOT", str(DEFAULT_STORAGE / "uploads"))
    LOGS_ROOT: str = _env("LOGS_ROOT", str(DEFAULT_STORAGE / "logs"))
    RUNTIME_MODE: str = _env("RUNTIME_MODE", "process")
    DOCKER_NETWORK: str = _env("DOCKER_NETWORK", "bodi_net")
    PUBLIC_BASE_URL: str = _env("PUBLIC_BASE_URL", "http://localhost:8000")
    APP_PORT_MIN: int = _env("APP_PORT_MIN", 20000, int)
    APP_PORT_MAX: int = _env("APP_PORT_MAX", 29999, int)
    DEFAULT_MAX_PROJECTS: int = _env("DEFAULT_MAX_PROJECTS", 5, int)
    DEFAULT_MAX_CPU_PERCENT: int = _env("DEFAULT_MAX_CPU_PERCENT", 80, int)
    DEFAULT_MAX_RAM_MB: int = _env("DEFAULT_MAX_RAM_MB", 512, int)
    DEFAULT_MAX_DISK_MB: int = _env("DEFAULT_MAX_DISK_MB", 1024, int)
    MAX_UPLOAD_MB: int = _env("MAX_UPLOAD_MB", 100, int)
    ADMIN_EMAIL: str = _env("ADMIN_EMAIL", "admin@bodi.hosting")
    ADMIN_USERNAME: str = _env("ADMIN_USERNAME", "admin")
    # Include the production Vercel origin; set CORS_ORIGINS explicitly on the
    # backend host if you use a custom domain or additional frontend origins.
    CORS_ORIGINS: str = _env(
        "CORS_ORIGINS",
        "https://modirn-hosting.vercel.app,http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000",
    )

    @property
    def cors_origins_list(self):
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()

for p in (settings.STORAGE_ROOT, settings.PROJECTS_ROOT, settings.UPLOADS_ROOT, settings.LOGS_ROOT):
    Path(p).mkdir(parents=True, exist_ok=True)
