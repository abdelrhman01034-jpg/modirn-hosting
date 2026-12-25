# Build the React frontend first.
FROM node:20-alpine AS frontend-build
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    STORAGE_ROOT=/var/lib/bodi/storage \
    PROJECTS_ROOT=/var/lib/bodi/storage/projects \
    UPLOADS_ROOT=/var/lib/bodi/storage/uploads \
    LOGS_ROOT=/var/lib/bodi/storage/logs
WORKDIR /app/backend
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ make curl bash ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app/ ./app/
COPY backend/alembic.ini ./alembic.ini
COPY backend/alembic/ ./alembic/
COPY --from=frontend-build /src/frontend/dist /app/frontend/dist
RUN mkdir -p /var/lib/bodi/storage/projects /var/lib/bodi/storage/uploads /var/lib/bodi/storage/logs
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
