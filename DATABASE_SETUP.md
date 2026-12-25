# BODI HOSTING Database Setup Guide

## Overview

BODI HOSTING uses SQLAlchemy ORM with Alembic for migrations. The default setup uses SQLite, but PostgreSQL is supported for production deployments.

## Default SQLite Setup

### Automatic Table Creation

On first startup, the application automatically creates all required tables:

```python
from app.models.db import engine, SessionLocal
from sqlalchemy import MetaData
MetaData(bind=engine).create_all()
```

This creates the following tables:
- `users` - user accounts, passwords, roles, subscriptions
- `session_tokens` - JWT session management with revocation
- `audit_logs` - activity tracking
- `projects` - user projects and configurations
- `env_vars` - per-project environment variables
- `domains` - custom domain mappings
- `deployments` - deployment records
- `activity_logs` - project activity tracking
- `daily_claims` - daily points claims
- `referral_codes` - referral code system
- `point_transactions` - points ledger
- `leaderboard_entries` - referral leaderboard

### SQLite Configuration

The default database URL is configured in `app/core/config.py`:

```python
DATABASE_URL: str = _env("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'backend' / 'bodi.db').as_posix()}")
```

#### SQLite for Production

SQLite is suitable for development and small deployments. For production multi-tenant hosting, consider PostgreSQL.

**Limitations of SQLite:**
- Not ideal for concurrent write access (locking issues)
- Maximum database size ~281 TB (theoretical), but practical limits lower
- No native user management (all access is via the file)
- Backup requires copying the `.db` file while the app is stopped

#### SQLite Advantages:
- Zero configuration - no database server required
- Works out-of-the-box on Termux, VPS, and shared hosting
- Easy backup (single file)
- Perfect for single-user or low-concurrency scenarios

## PostgreSQL Setup

### Configuration

1. **Set the DATABASE_URL** in `.env`:
   ```
   DATABASE_URL=postgresql://bodi_user:your_password@db_host:5432/bodi_db
   ```

2. **Required PostgreSQL extensions**:
   - `pgcrypto` (for password hashing if stored natively)
   - `uuid-ossp` (for session UUID generation)

3. **Create the database and user** (if not using a control panel):
   ```bash
   createuser -s bodi_user
   createdb -O bodi_user bodi_db
   ```

4. **Set SSL mode** (if required):
   ```
   DATABASE_URL=postgresql://bodi_user:your_password@db_host:5432/bodi_db?sslmode=require
   ```

### Alembic Migrations

BODI HOSTING uses Alembic for database schema management.

#### Initial Migration Setup

```bash
cd backend
# Create the first migration (if none exists)
alembic init alembic

# Or if alembic is already initialized:
alembic revision --autogenerate -m "initial schema"
alembic upgrade head
```

#### Running Migrations

```bash
# Apply pending migrations
alembic upgrade head

# Show current revision
alembic current

# Rollback last migration
alembic downgrade -1

# List all migrations
alembic history
```

#### Migration History

The existing migrations are in `backend/alembic/versions/`:
- `7a91761ac2fa_make_email_nullable_for_password_only_.py`
- `d9d4fd138b58_add_daily_points_and_referral_tables.py`

To create a new migration:
```bash
alembic revision --autogenerate -m "describe the change"
alembic upgrade head
```

### Database Backup

#### SQLite Backup

```bash
# Backup while app is running (copy the file)
cp backend/bodi.db backend/backups/bodi_$(date +%Y%m%d_%H%M%S).db

# Or use the provided backup script
bash ../scripts/backup.sh
```

#### PostgreSQL Backup

```bash
# Using pg_dump
pg_dump -h db_host -U bodi_user -d bodi_db > bodi_$(date +%Y%m%d).sql

# With compression
pg_dump -h db_host -U bodi_user -d bodi_db | gzip > bodi_$(date +%Y%m%d).sql.gz

# Automated backup script
#!/bin/bash
pg_dump -h db_host -U bodi_user -d bodi_db | gzip > /backups/bodi_$(date +%Y%m%d).sql.gz
```

### Database Migration from SQLite to PostgreSQL

1. **Export SQLite data**:
   ```bash
   sqlite3 backend/bodi.db .dump > sqlite_dump.sql
   ```

2. **Modify the dump** (if needed):
   - Remove SQLite-specific syntax
   - Adjust sequence ownership
   - Ensure proper types

3. **Import to PostgreSQL**:
   ```bash
   psql -h db_host -U bodi_user -d bodi_db < sqlite_dump.sql
   ```

4. **Run Alembic migrations**:
   ```bash
   cd backend
   alembic upgrade head
   ```

5. **Verify all tables and data**:
   ```bash
   psql -h db_host -U bodi_user -d bodi_db -c "\dt"
   ```

### Database Schema Overview

#### Key Tables

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `users` | Account management | id, username, password_hash, role, is_active, is_suspended, duration_days, created_at |
| `session_tokens` | JWT session management | id, user_id, jti, revoked, created_at, expires_at |
| `audit_logs` | Activity tracking | id, user_id, action, detail, ip_address, created_at |
| `projects` | User projects | id, owner_id, name, slug, runtime, status, port, public_slug, deploy_status |
| `env_vars` | Per-project env vars | id, project_id, key, value (masked), is_secret, created_at |
| `deployments` | Deployment records | id, project_id, status, log, created_at, finished_at |
| `daily_claims` | Daily points system | id, user_id, claimed_at, reward_days, ip_address, user_agent, claim_type |
| `referral_codes` | Referral system | id, user_id, code, used_by, reward_days, is_active, created_at |
| `point_transactions` | Points ledger | id, from_user_id, to_user_id, amount, description, transaction_type, created_at |
| `leaderboard_entries` | Referral leaderboard | id, user_id, points, referral_count, period, updated_at |

#### Indexes

Key indexes for performance:
- `users.username` - unique index for login
- `users.email` - index (nullable)
- `projects.owner_id` - index for owner lookups
- `projects.status` - index for status queries
- `referral_codes.code` - unique index for code validation
- `referral_codes.user_id` - index for user's referral codes
- `point_transactions.to_user_id` - index for receiving transactions
- `leaderboard_entries.points` - index for leaderboard sorting
- `session_tokens.jti` - index for token revocation
- `session_tokens.user_id` - index for user sessions

## Upgrading Database Schema

When adding new features or columns:

1. **Add column to SQLAlchemy model**:
   ```python
   class User(Base):
       __tablename__ = "users"
       id = Column(Integer, primary_key=True)
       # ... existing columns ...
       new_column = Column(String(100), nullable=True)  # add new column
   ```

2. **Create migration**:
   ```bash
   cd backend
   alembic revision --autogenerate -m "Add new_column to users"
   ```

3. **Apply migration**:
   ```bash
   alembic upgrade head
   ```

4. **Update any code** that references the new column

## Downgrading

```bash
# Rollback one migration
alembic downgrade -1

# Rollback to specific revision
alembic downgrade base
```

## Supported Databases

| Feature | SQLite | PostgreSQL |
|---------|--------|------------|
| Auto-creation | ✅ Yes | ✅ Yes |
| Alembic migrations | ✅ Yes | ✅ Yes |
| Connection pooling | Built-in | Recommended via pgpool |
| Concurrent access | Limited | Excellent |
| Production suitability | Development/Small | Recommended |
| Backup complexity | Single file | pg_dump / custom |
| Termux compatibility | ✅ Yes | ✅ Yes (with PostgreSQL server) |