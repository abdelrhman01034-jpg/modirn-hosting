# BODI HOSTING Provider Setup Guide

## Overview

This guide covers deploying BODI HOSTING across different hosting providers and environments. Choose the setup that matches your infrastructure.

## 1. Self-Hosted (VPS, Dedicated, Cloud)

### Minimum Requirements

| Resource | Minimum | Recommended |
|----------|---------|-------------|
| CPU | 1 core | 2+ cores |
| RAM | 512 MB | 1 GB+ |
| Storage | 1 GB disk space | 10 GB+ |
| Bandwidth | 1 GB/month | Unlimited or generous |

### Supported Operating Systems

- Ubuntu 20.04+/22.04+ (recommended)
- Debian 11+/12+
- CentOS 8+/Rocky Linux 8+
- Arch Linux
- Windows (via WSL2)

### Installation Steps

```bash
# 1. Install system dependencies
# Ubuntu/Debian example
sudo apt update
sudo apt install -y python3 python3-pip python3-venv nginx certbot python3-bcrypt

# 2. Clone and setup
git clone <url> bodi-hosting
cd bodi-hosting

# 3. Environment configuration
cp .env.example .env
# Edit .env:
#   - Generate SECRET_KEY: python3 -c "import secrets; print(secrets.token_hex(32))"
#   - Do not set ADMIN_PASSWORD; create the first admin with: python3 scripts/setup_admin.py
#   - Set PUBLIC_BASE_URL=https://your-domain.com
#   - Choose RUNTIME_MODE=process (no Docker needed) or RUNTIME_MODE=docker

# 4. Install Python dependencies
cd backend
source ../.venv/bin/activate  # or: python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# 5. Initialize database
python -c "from app.models.db import engine; from sqlalchemy import MetaData; MetaData(bind=engine).create_all()"
# Or just start the app - tables create on first run

# 6. Start the backend
nohup python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 > /var/log/bodi.log 2>&1 &

# 7. Build and serve frontend
cd ../frontend
npm run build
# Frontend dist will be served by the backend automatically

# 8. Setup reverse proxy (Caddy example)
# See deploy/Caddyfile for configuration
# sudo snap install caddy  # or: apt install caddy
# sudo systemctl enable caddy
```

### System Service (Systemd)

Create `/etc/systemd/system/bodi-hosting.service`:

```ini
[Unit]
Description=BODI HOSTING Control Panel
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/bodi-hosting/backend
ExecStart=/opt/bodi-hosting/backend/.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=5
Environment=PATH=/opt/bodi-hosting/backend/.venv/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin
EnvironmentFile=/opt/bodi-hosting/.env

# Security
User=bodi
Group=bodi

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable bodi-hosting.service
sudo systemctl start bodi-hosting.service
```

### Nginx Reverse Proxy

```nginx
# /etc/nginx/sites-available/bodi
server {
    listen 80;
    server_name your-domain.com;

    # Redirect HTTP to HTTPS
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    # Increase body size for file uploads
    client_max_body_size 100M;

    # WebSocket terminal
    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400;
    }

    # API routes
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 300;
    }

    # Serve static files from frontend
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 2. Docker Compose Deployment

### Production Stack

```yaml
# docker-compose.yml (already provided)
version: "3.8"

services:
  bodi:
    build: ./backend
    container_name: bodi_hosting
    restart: unless-stopped
    ports:
      - "8000:8000"
    env_file:
      - .env
    volumes:
      - bodi_data:/var/lib/bodi
      # Uncomment for Docker mode
      # - /var/run/docker.sock:/var/run/docker.sock
    depends_on:
      - postgres
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]
      interval: 30s
      timeout: 5s
      retries: 3

  postgres:
    image: postgres:16-alpine
    container_name: bodi_postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: bodi
      POSTGRES_USER: bodi
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-change_me}
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U bodi"]
      interval: 10s
      timeout: 5s
      retries: 5

  caddy:
    image: caddy:2-alpine
    container_name: bodi_caddy
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./deploy/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
    depends_on:
      - bodi
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]
      interval: 30s
      timeout: 5s
      retries: 3

volumes:
  bodi_data:
  pg_data:
  caddy_data:
  caddy_config:
```

### Docker Mode (Production Multi-Tenant)

Set `RUNTIME_MODE=docker` in `.env` and ensure Docker is available:

```bash
# The backend will automatically use Docker mode
# Each project runs in its own container with resource limits
```

### Development Mode

```bash
# Simple local development without Docker
RUNTIME_MODE=process
docker compose up -d  # Only for dependencies if needed
```

## 3. Termux/Android Deployment

### Prerequisites

- Termux app installed on Android
- `pkg install python bcfig psutil nginx curl`

### Installation

```bash
# Install Python and dependencies
pkg install python python-pip
pip install -r /data/data/com.termux/files/home/bodi-hosting/backend/requirements.txt

# Setup data directories
mkdir -p /data/data/com.termux/files/home/bodi-hosting/storage/{projects,uploads,logs}

# Initialize database
cd /data/data/com.termux/files/home/bodi-hosting/backend
python -c "from app.models.db import engine; from sqlalchemy import MetaData; MetaData(bind=engine).create_all()"

# Start the backend
cd backend
nohup python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 > /data/data/com.termux/files/home/bodi-hosting/storage/logs/bodi.log 2>&1 &

# Build frontend
cd /data/data/com.termux/files/home/bodi-hosting/frontend
npm install
npm run build

# Access at http://127.0.0.1:8000 or your Android IP
```

### Access from Other Devices on Same WiFi

```bash
# Find your IP
ifconfig wlan0 | grep "inet "

# Use the IP in .env
PUBLIC_BASE_URL=http://<your-android-ip>:8000
# Or access directly at http://10.0.0.1:8000
```

### Limitations on Android

- Process mode only (no Docker)
- Limited system resource access
- Battery optimizations may interrupt long-running processes
- Best for testing/evaluation, not production