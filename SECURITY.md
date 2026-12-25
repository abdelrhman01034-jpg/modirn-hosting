# BODI HOSTING Security Guide

## Security Model

BODI HOSTING employs a defense-in-depth approach with multiple layers of security. This document outlines the security practices, configurations, and considerations for operating a BODI HOSTING instance.

## 1. Authentication & Authorization

### Password Hashing

- **Algorithm**: bcrypt with explicit 72-byte UTF-8 limit
- **Implementation**: `bcrypt.hashpw(password.encode("utf-8")[:72], bcrypt.gensalt())`
- **Verification**: `bcrypt.checkpw(password.encode("utf-8")[:72], hashed.encode("utf-8"))`
- **Collision prevention**: System checks that no two users share the same password hash
- **Unique passwords**: Each password hash must be unique across the entire user base

### JWT Session Management

- **Token format**: HS256 signed with SECRET_KEY from configuration
- **JTI (JWT ID)**: DB-backed tracking for token revocation
- **Session revocation**: On logout, the JTI is marked as revoked in the database
- **Session fixation prevention**: New JTI generated on each authentication
- **Token lifecycle**:
  1. User logs in → JTI created and stored in `session_tokens` table
  2. Each auth request regenerates the JTI, revoking the old one
  3. User logs out → old JTI marked as revoked
  4. Account suspended → all sessions invalidated
  5. Password change → existing sessions remain valid (intentional for session continuity)

### Role-Based Access Control

- **`role=user`**: Standard user - can create/manage own projects, claim daily points, use referral codes
- **`role=admin`**: Administrator - has access to all admin endpoints plus user management
- **Authorization enforcement**: Server-side via `require_admin` dependency, NOT just UI hiding
- **Admin endpoints** require explicit admin role verification:
  - `GET/POST/DELETE /api/admin/users`
  - `GET/POST /api/admin/broadcast`
  - `GET /api/admin/stats`, `/api/admin/audit`, `/admin/activity`
  - `POST /api/admin/users/renew/{user_id}`

## 2. Path Traversal Protection

### File Operations

All file path operations undergo rigorous validation:

```python
def safe_path(project_id: int, rel: str) -> Path:
    base = project_dir(project_id).resolve()
    rel = (rel or ".").replace("\\", "/").lstrip("/")
    target = (base / rel).resolve()
    if not str(target).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

### Protections

- **Base directory check**: Resolved path must start within the project directory
- **Double encoding prevention**: Backslashes are normalized to forward slashes
- **Leading slash stripping**: Prevents absolute path injection
- **API-level validation**: Every file endpoint validates paths

### Affected Endpoints

- `GET/POST /api/projects/{id}/files/...`
- `GET/POST /api/projects/{id}/env`
- `GET/POST /api/projects/{id}/deploy`

### ZIP-Slip Protection

When extracting zip files, each member path is validated:

```python
for member in z.namelist():
    member_path = (dest / member).resolve()
    if not str(member_path).startswith(str(base)):
        raise HTTPException(status_code=400, detail="Unsafe zip entry detected")
```

### Upload Security

- **Size limits**: Configurable via `MAX_UPLOAD_MB` in `.env` (default: 100MB)
- **Streaming upload**: Files are written in chunks with size checking
- **Filename sanitization**: Automatic cleanup of uploaded filenames
- **Malware scanning**: Not implemented - admin responsibility

```python
max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
# During upload:
if size > max_bytes:
    raise HTTPException(status_code=400, detail=f"File exceeds max upload size")
```

## 3. Command Allowlisting (Packages)

### Package Installation Command Allowlist

The `/api/projects/{id}/packages/install` endpoint uses an allowlist of safe commands:

```python
allowed_prefixes = (
    "npm ", "npx ", "pip ", "python ", "python3 ", "node ", "composer ",
    "mvn ", "gradle ", "go ", "cargo ", "bundle ", "gem ", "dotnet ",
    "gcc ", "g++ ", "make", "php ", "ruby ", "perl ", "bash ", "sh ",
    "ls", "cat ", "echo ", "pwd", "env", "mkdir ", "cp ", "mv "
)
```

### Command Validation

- The requested command must match one of the allowed prefixes
- Any command not in the allowlist is rejected with:
  - `HTTP 400: "Command not allowed via this endpoint. Use the Terminal for arbitrary commands."`
- This prevents arbitrary shell command injection through the package installation endpoint

### What's Allowed

| Category | Examples |
|----------|----------|
| **Package managers** | `pip install requests`, `npm install express` |
| **Build tools** | `make`, `gcc main.c -o main`, `dotnet build` |
| **Language runtimes** | `python main.py`, `node index.js`, `php -S host:port` |
| **System utils** | `ls`, `cat`, `echo`, `pwd`, `env`, `mkdir`, `cp`, `mv` |
| **Environment** | `env` (show environment variables) |

### What's Blocked

- `rm -rf /`, `cat /etc/passwd`, `curl | bash`, etc.
- Any command using `;`, `&`, `|`, `` ` ``, `$`, `>`, `<` metacharacters
- Downloaders, wget, curl (use the terminal instead)
- Python `os.system()`, `subprocess` with dangerous commands

### Bypassing Attempts

The system checks for shell metacharacters in package names:
```python
if any(c in pkg for c in ";&|`$><\n\r"):
    raise HTTPException(status_code=400, detail="Invalid package name")
```

## 4. Environment Variable Security

### Masking in API Responses

By default, environment variables marked as `is_secret=true` have their values masked:

```python
def _mask(v: EnvVar) -> EnvVarOut:
    val = v.value
    if v.is_secret and val:
        if len(val) <= 4:
            val = "****"
        else:
            val = val[:2] + "*" * min(12, len(val) - 4) + val[-2:]
    return EnvVarOut.model_validate(r)
```

### Injection Prevention

- Environment variables are injected at project start time only
- Variables are sanitized to string values only
- No variable is written to logs during normal operation
- The `.env` file containing master secrets should be kept secure and not committed to version control

### Per-Project Env Vars

- Each project can have its own set of environment variables
- Variables are injected into the process environment at project start
- Variables are NOT persisted in the application database as plain text (they are, but masked in API responses)
- To change env vars, restart the project after saving

## 5. Terminal Security

### WebSocket Terminal Isolation

- Each project gets its own PTY (Pseudo-Terminal) process
- Projects run under their own process group ( `start_new_session=True` )
- Kill signals are sent to the process group, not just the main process
- The terminal is confined to the project's working directory

### Process Group Termination

```python
# Send SIGTERM to the entire process group
os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
```

### Protections

- **No Docker socket access**: The terminal does not have access to the Docker socket
- **No host filesystem access**: Confined to project directory via `cwd` parameter
- **No network access from terminal**: Projects cannot make outbound connections from the terminal
- **Timeout-based kill**: If a process doesn't terminate gracefully, it's force-killed after 5 seconds
- **SIGKILL fallback**: SIGTERM is followed by SIGKILL if the process doesn't exit

### User Context

- Terminal runs under the project owner's user context
- Projects cannot access other users' directories
- Admin can terminate any project's terminal
- Regular users can only terminate their own projects

## 6. Database Security

### SQL Injection Prevention

- All SQL queries use SQLAlchemy ORM with parameterized queries
- No raw SQL execution in the API layer
- Alembic migrations use ORM-style operations

### Database Credentials

- **Default**: SQLite database file (`backend/bodi.db`)
- **Production**: Use PostgreSQL with strong credentials
- **Connection string**: Configured via `DATABASE_URL` in `.env`
- **Password storage**: bcrypt hashed, never stored in plaintext
- **SQLite file permissions**: Set appropriately (0600 or similar)

### Backup Security

- Backups contain the full database including user passwords (hashed)
- Backup files should be stored securely (encrypted, access-restricted)
- Database dumps should be transferred over secure channels
- Old backups should be regularly purged

### SQL Injection in Alembic

- Alembic migrations use SQLAlchemy Core/ORM operations
- Raw SQL in migrations should use parameterized queries
- No user input should be interpolated directly into migration SQL

## 7. API Security

### CORS Configuration

- Origins configured via `CORS_ORIGINS` in `.env`
- Default: `http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000`
- `allow_credentials=True` for JWT cookie support
- Methods: `["*"]` (all methods allowed)
- Headers: `["*"]` (all headers allowed)

### Rate Limiting (not currently implemented but planned)

- Consider adding rate limiting for:
  - Authentication endpoints (brute force protection)
  - API project creation (resource exhaustion)
  - File upload endpoints (DoS prevention)
  - Broadcast system (spam prevention)

### Input Validation

- All API inputs are validated using Pydantic models
- String length limits enforced
- Integer range validation
- Enum validation for finite choice sets
- Email format validation
- Password minimum length (6 characters)

### Error Handling

- Errors should not leak sensitive information
- HTTP error codes are standardized
- Stack traces are hidden in production responses
- Generic error messages are shown to end users
- Detailed logging is available in server logs (not API responses)

## 8. Deployment Security

### Caddy/Nginx Configuration

- **HTTPS**: Always use Let's Encrypt certificates via Caddy or Certbot+Nginx
- **TLS version**: Use TLS 1.2 or higher
- **HTTP/2**: Enable for improved performance
- **Header security**:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` or `SAMEORIGIN`
  - `X-XSS-Protection: 1; mode=block`
  - `Strict-Transport-Security` (HSTS) for HTTPS

### Reverse Proxy Rules

- **WebSocket pass-through**: `/ws/` routes must maintain WebSocket upgrade headers
- **API proxy**: `/api/` routes forwarded to backend
- **Static file serving**: Frontend dist served directly
- **Health checks**: `/api/health` endpoint for load balancer monitoring

### Docker Security (if using RUNTIME_MODE=docker)

- **No privileged containers**: Containers run without `--privileged`
- **Resource limits**: CPU and memory limits per container
- **No Docker socket mounting**: External workers only
- **Container isolation**: Each project in its own container
- **Network isolation**: Containers not directly accessible from internet

### Process Mode (default) Security

- **Isolated directories**: Each project has its own project directory
- **Process group supervision**: Projects monitored and managed by the API
- **Clean termination**: Processes are properly killed on shutdown
- **No container overhead**: More efficient than Docker, but less isolation
- **Best for**: Single-tenant, VPS, or trusted environment setups

## 9. Common Vulnerabilities & Mitigations

### Vulnerability: Password Collision

- **Risk**: If two users have the same password hash, authentication becomes ambiguous
- **Mitigation**: System enforces unique password hashes across all users; users must choose unique passwords

### Vulnerability: Session Revocation Race

- **Risk**: Concurrent auth requests could cause race conditions in session management
- **Mitigation**: JTI-based revocation is atomic per-token; the system handles concurrent requests correctly

### Vulnerability: Path Traversal

- **Risk**: User-supplied paths could escape project directories
- **Mitigation**: `safe_path()` function validates all paths resolve within project directory

### Vulnerability: Command Injection (Packages)

- **Risk**: Arbitrary command execution through package installation
- **Mitigation**: Command allowlist prevents non-whitelisted commands; terminal available for arbitrary commands

### Vulnerability: Unsafe ZIP Extraction

- **Risk**: Zip-slip vulnerability during file extraction
- **Mitigation**: All zip member paths are validated to stay within the target directory

### Vulnerability: Weak Secret Key

- **Risk**: If `SECRET_KEY` is predictable, JWT tokens can be forged
- **Mitigation**: Generate a long random secret (32+ bytes) and keep it secure in `.env`

### Vulnerability: Default Credentials

- **Risk**: Hardcoded or default admin credentials in production
- **Mitigation**: No default admin password exists in code or `.env`. The first Super Admin is created only through `python3 scripts/setup_admin.py`, which forces a strong interactive password, stores a bcrypt hash, and refuses to alter anything if an admin already exists. Public registration always creates `role="user"` only.

### Vulnerability: Information Disclosure

- **Risk**: Error messages could reveal system details
- **Mitigation**: Generic error responses in API; detailed logs only in server output

### Vulnerability: Cross-Site Scripting (XSS)

- **Risk**: User-supplied content could contain scripts
- **Mitigation**: Content Security Policy (CSP) headers, input sanitization, avoid `innerHTML` with unsanitized data

### Vulnerability: Cross-Site Request Forgery (CSRF)

- **Risk**: Authenticated users could be tricked into making unwanted requests
- **Mitigation**: Same-site cookie policy (`samesite="lax"`), CSRF not currently a primary concern due to API bearer token auth

## 10. Security Checklist

### Initial Setup

- [ ] Create the first Super Admin via `scripts/setup_admin.py` (strong password, never in `.env`)
- [ ] Generate strong SECRET_KEY (32+ random bytes)
- [ ] Configure DATABASE_URL for production (PostgreSQL recommended)
- [ ] Set up HTTPS (Caddy automatic or Certbot Nginx)
- [ ] Configure PUBLIC_BASE_URL to your real domain
- [ ] Review and adjust CORS origins for your deployment
- [ ] Set up automated backups (`scripts/backup.sh`)

### Ongoing Maintenance

- [ ] Rotate admin passwords quarterly
- [ ] Update Python dependencies (`pip install --upgrade -r requirements.txt`)
- [ ] Monitor logs for suspicious activity
- [ ] Review audit logs monthly
- [ ] Check SSL certificate expiry
- [ ] Verify backup integrity monthly
- [ ] Review user accounts and suspend inactive ones
- [ ] Update runtime adapters and dependencies

### Hardening

- [ ] Enable CSP headers at reverse proxy level
- [ ] Implement rate limiting at reverse proxy level
- [ ] Set up intrusion detection/monitoring
- [ ] Configure firewall rules (allow only necessary ports)
- [ ] Regular security penetration testing
- [ ] Keep OS and dependencies updated
- [ ] Review and update the .env file periodically

## 11. Reporting Security Issues

If you discover a security vulnerability in BODI HOSTING:

1. **Do not disclose** the vulnerability publicly
2. **Contact the project maintainers** through the private channel
3. **Provide detailed information**:
   - Description of the vulnerability
   - How to reproduce it
   - affected endpoints or features
   - Your deployment environment
   - Steps to fix (if known)
4. **Expected response**: Acknowledgment within 48 hours, fix timeline based on severity

Security is a shared responsibility between the platform and the deployment administrator. Please keep your installation updated and follow best practices for server security.