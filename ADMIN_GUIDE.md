# BODI HOSTING Admin Guide

## Admin Access

### Login

- **URL**: `https://your-domain.com/admin` or `http://localhost:8000/admin`
- **Login page**: `/login` — password-only (no username field)
- **First Super Admin**: created once from the project root with `python3 scripts/setup_admin.py` (hidden password prompt, bcrypt hash, no public admin signup)
- **Default password**: none — there is no hardcoded or default admin password
- **Re-running setup**: refused automatically if an admin already exists; existing users are never modified
- **Changing the admin password later**: `python3 scripts/setup_admin.py --reset` (hidden prompt, bcrypt hash, revokes old admin sessions, no new account)

### Admin Panel Features

## 1. User Management

### View All Users

Navigate to `/admin/users` to see all registered users with their details:
- Username and email
- Account status (active/suspended)
- Subscription expiration
- Project quotas and resource limits
- Creation date

### Create New User

1. Click "Create User" or `POST /api/admin/users`
2. Fill in the form:
   - **Username**: Unique identifier (no spaces)
   - **Email**: User's email address
   - **Password**: Password for the new account (must be unique per the system's collision check)
   - **Role**: `user` or `admin`
   - **Max Projects**: Maximum projects this user can create
   - **Max CPU %**: Maximum CPU percentage for their projects
   - **Max RAM MB**: Maximum RAM in MB for their projects
   - **Max Disk MB**: Maximum disk space in MB for their projects
   - **Duration (days)**: Subscription duration (null = indefinite/expires never)
3. Click "Create" - the system will validate password uniqueness
4. The new user can immediately log in with their credentials

### Edit User

1. Click on a user to view details
2. Click "Edit" or use `PATCH /api/admin/users/{user_id}`
3. Modify any field:
   - **Role**: Change between user and admin
   - **Is Suspended**: Toggle account suspension
   - **Max Projects**: Adjust project quota
   - **Resource Limits**: CPU, RAM, disk limits
   - **Duration**: Extend or reset subscription
   - **Password**: Set a new unique password (must pass collision check)
4. Click "Save changes"

### Suspend / Activate Account

- **Suspend**: Toggle "Is Suspended" to true - the user cannot log in or create projects
- **Activate**: Toggle "Is Suspended" to false - restored account regains full access
- **Suspended users** cannot:
  - Log in to the platform
  - Create new projects
  - Claim daily points
  - Use referral codes

### Renew Expired Subscription

1. Go to user details page
2. Click "Renew Subscription" or `POST /api/admin/users/renew/{user_id}`
3. The system extends the subscription by 30 days (or the configured renewal period)
4. The user's `duration_days` is increased by 30
5. If the user had no active subscription, a default 30-day subscription is set
6. An audit log entry is created automatically

### Set Project Limits

When creating or editing a user, set these resource limits:

| Limit | Description | Default |
|-------|-------------|---------|
| **Max Projects** | Maximum number of concurrent projects | 5 |
| **Max CPU %** | Maximum CPU percentage for each project | 80 |
| **Max RAM MB** | Maximum RAM in MB for each project | 512 |
| **Max Disk MB** | Maximum disk space in MB for each project | 1024 |

These limits are enforced:
- When a user tries to create a new project (`_check_project_quota` checks these)
- When starting/running projects (resource monitoring)
- Project resources cannot exceed user limits

## 2. Project Management

### View All Projects

Navigate to `/admin/projects` to see all projects with:
- Project name and owner
- Runtime type and status
- Resource usage (CPU, RAM)
- Uptime and last activity
- Public URL and custom domain

### Stop/Start Projects

- **Stop**: Select project(s) and click "Stop" - sends SIGTERM to process group
- **Start**: Select stopped project and click "Start" - resolves start command and launches
- **Restart**: Stop then start the project automatically

### Delete Projects

- **Delete**: Permanently removes the project and all associated data
- **Confirmation**: You'll be shown what data will be affected before deletion
- **Cannot delete own project** if it's your admin account (self-protection)

## 3. Broadcast/Announcement System

### Send Admin Announcement

1. Navigate to `/admin/broadcast`
2. Fill in the broadcast form:
   - **Message**: The announcement text
   - **Target**:
     - `all` - send to all users
     - `active` - send to active (non-suspended) users
     - `selected` - send to specific user IDs
   - **User IDs**: (required if target is "selected") comma-separated list of user IDs
3. Click "Send Broadcast"

### Broadcast Behavior

- The message is recorded in audit logs
- Notifications are created for each target user (audit log entries with action `user.broadcast_received`)
- The system tracks broadcast history for later review
- Estimated recipient count is shown before sending (preview mode)

### Broadcast History

- View all past broadcasts at `/admin/broadcast/history`
- Each entry shows:
  - Admin who sent the broadcast
  - Target group (all/active/selected)
  - Message snippet
  - Timestamp
- Useful for compliance and auditing

### Preview Broadcast

- Before sending, use the "Preview" feature
- See estimated recipient count
- View list of users who would receive the message
- Adjust target audience if needed

## 4. System Monitoring

### System Stats

- View at `/admin/stats` or `GET /api/admin/stats`
- Includes:
  - CPU usage (system-wide)
  - Memory usage (total, used, percentage)
  - Disk usage (total, used, percentage)
  - User count, project count, running projects
  - Runtime mode and environment
  - Per-user expiration status

### Activity Log

- View at `/admin/activity` or `GET /api/admin/activity`
- Shows recent user actions:
  - Who did what
  - When
  - Which project (if applicable)
  - IP addresses (when available)

### Audit Log

- View at `/admin/audit` or `GET /api/admin/audit`
- Comprehensive record of all administrative actions:
  - User creation, modification, deletion
  - Subscription renewals
  - Broadcast sends
  - Project starts/stops/deletes
  - System configuration changes
- Includes admin user ID, action type, detail, and timestamp
- Useful for compliance and debugging

## 5. Server Configuration

### Runtime Mode

- **`RUNTIME_MODE=process`** (default): Projects run as subprocesses
  - No Docker required
  - Works on VPS, bare metal, and Termux
  - Isolated project directories
  - Resource monitoring via process supervision

- **`RUNTIME_MODE=docker`**: Projects run in Docker containers
  - Requires Docker on the host
  - Stronger multi-tenant isolation
  - CPU and memory limits per container
  - Recommended for production multi-tenant hosting

### Resource Monitoring

The admin panel shows real-time metrics:
- Per-project CPU % and memory MB
- Process status (running/stopped/error)
- Uptime tracking
- Exit codes on crashes

### Process Management

- **Start**: Launch a project with its start command
- **Stop**: Graceful shutdown with SIGTERM, fallback to SIGKILL
- **Restart**: Stop then start automatically
- **Adopt**: After API restart, adopt already-running child processes

### Custom Domains

- Add custom domains per project via the admin panel
- Verify domain ownership
- SSL status tracking (pending/active/failed)
- DNS proxy configuration guidance

## 6. Security Practices

### Password Security

- All passwords are hashed with bcrypt (72-byte UTF-8 limit enforced)
- Password collision prevention - no two users can have the same password
- Admin should change default password immediately
- Passwords are never stored in plaintext

### Session Security

- JWT tokens with DB-backed `jti` (JWT ID) for revocation
- Session fixation prevention - token regenerated on each auth
- Automatic session revocation on logout
- Suspended accounts are automatically locked out

### Admin Security

- All admin endpoints require `role=admin` verification
- Authorization enforced on server side (not just UI hiding)
- Audit logging for all admin actions
- IP tracking on sensitive operations

### Path Traversal Protection

- All file paths are resolved and checked to remain inside project directories
- ZIP extraction checked for zip-slip attacks
- Upload size limits enforced (configurable via `MAX_UPLOAD_MB`)
- File write operations sanitize paths

### Network Security

- HTTPS termination at Caddy/Nginx with Let's Encrypt
- Do not expose localhost URLs in production
- CORS origins configured via `.env`
- API rate limiting not currently implemented but planned

## 7. Maintenance Tasks

### Regular Backups

```bash
# Using the provided backup script
bash /path/to/bodi-hosting/scripts/backup.sh

# Backup location: storage/backups/ with timestamps
# Restore: stop app, replace .db or storage files, restart
```

### Database Maintenance

```bash
# Check for stale sessions
alembic current

# Vacuum SQLite (if heavily used)
sqlite3 bodi.db "VACUUM;"

# Update schema via migrations
alembic revision --autogenerate -m "description"
alembic upgrade head
```

### Log Rotation

- Project logs are appended to `storage/logs/project_{id}.log`
- System logs at `storage/logs/bodi.log` (if using manual start)
- Consider implementing log rotation for long-running production setups

### Security Updates

- Regularly check for Python dependency vulnerabilities
- `pip install --upgrade -r requirements.txt` to update
- Rebuild and restart after dependency updates
- Monitor Caddy/LetsEncrypt certificate expiry

### User Account Cleanup

- Periodically review suspended accounts
- Remove inactive users if needed
- Clean up orphaned project data
- Review audit logs for unusual activity