# BODI HOSTING User Guide

## Getting Started

### First-time Login

1. **Access the panel**: Visit `https://your-domain.com` (or `http://localhost:8000` for local setups)
2. **Register a new account**: Click "Sign Up" or go to `/api/auth/register`
   - Choose a unique username
   - Provide an email address (optional for password-only auth)
   - Set a password (minimum 6 characters)
   - The system will validate the password is unique across all accounts
3. **Log in**: Use your username/password credentials
4. **Set up your first project**: Create a new project from your dashboard

### Password-Only Authentication

BODI HOSTING supports password-only authentication - no username needed for login:
- You log in with just your password
- Your password hash is unique across the entire system
- JWT session is managed server-side
- You can log out to revoke your session

## Dashboard Overview

### Home Section

The dashboard displays:
- **Resource usage**: CPU, RAM, and disk stats for your account
- **Project list**: All your created projects with status
- **Quick actions**: Create project, view settings, etc.
- **Resource quotas**: Your maximum allowed projects and resources
- **Subscription status**: Expiration date and remaining days

### Project Cards

Each project shows:
- **Name**: Your project name
- **Runtime**: Python, Node.js, static, PHP, etc.
- **Status**: Stopped, Running, Building, Error
- **Public URL**: Generated URL for public access
- **Actions**: Start, Stop, Restart, Delete, Settings

## Creating Your First Project

### Project Creation Steps

1. **Navigate to "Create Project"** or click the + button
2. **Fill in the form**:
   - **Project Name**: Display name for your project
   - **Runtime**: Choose the programming language/runtime:
     - `static` - HTML/CSS/JS files
     - `python` - Python applications (detects main.py, app.py, requirements.txt)
     - `node` - Node.js applications (detects package.json)
     - `javascript` - JavaScript projects
     - `php` - PHP applications
     - `typescript` - TypeScript projects
     - `c`, `cpp`, `go`, `rust`, `ruby`, `perl`, `bash` - Other runtimes
   - **Description**: Optional description (visible in dashboard only)
   - **Start Command**: Custom command to start your project (overrides default)
   - **Build Command**: Optional build command (e.g., `npm install`, `pip install -r requirements.txt`)
   - **Entry File**: Custom entry point (overrides default detection)
3. **Click "Create"** - the system will:
   - Generate a unique slug for your project
   - Allocate an internal port (from the configured range)
   - Scaffold the project directory with starter files
   - Create the project record in the database
4. **Wait for scaffolding** - this takes a few seconds
5. **Start your project** - click the Start button

### Runtime Selection Guide

| Runtime | Use case | Detection files |
|---------|----------|-----------------|
| **static** | HTML/CSS/JS websites | `index.html` |
| **python** | Python web apps | `main.py`, `app.py`, `requirements.txt` |
| **node** | Node.js applications | `package.json`, `index.js` |
| **javascript** | Plain JS | `index.js` |
| **typescript** | TypeScript apps | `tsconfig.json` |
| **php** | PHP scripts | `index.php`, `composer.json` |
| **c** | C compiled programs | `main.c`, `Makefile` |
| **cpp** | C++ compiled programs | `main.cpp`, `CMakeLists.txt` |
| **go** | Go programs | `go.mod`, `main.go` |
| **rust** | Rust programs | `Cargo.toml` |
| **ruby** | Ruby applications | `Gemfile`, `app.rb` |
| **perl** | Perl scripts | `main.pl`, `app.pl` |
| **bash** | Bash scripts | `start.sh`, `main.sh` |

### Project Settings

After creation, you can modify:
- **Environment Variables**: Per-project secrets and config (`/api/projects/{id}/env`)
- **Custom Domain**: Add your own domain for the project
- **Resource Limits**: Override user-level limits for this project
- **Auto-Restart**: Automatically restart on crash (boolean)
- **Working Directory**: Subdirectory within the project to serve from

### Starting and Stopping

#### Start Project

1. Click the "Start" button on your project card
2. The system resolves the start command and launches the process
3. A PID (Process ID) is assigned
4. Status changes from "stopped" to "running"
5. Logs are written to `storage/logs/project_{id}.log`
6. The public URL becomes active

#### Stop Project

1. Click the "Stop" button
2. The process receives SIGTERM
3. Wait for graceful shutdown (5 second timeout)
4. If still running, SIGKILL is sent
5. Status changes to "stopped"
6. PID is cleared
7. Logs remain for history

#### Restart Project

- Stops the project automatically if running
- Starts the project again
- Useful after making code changes
- Preserves the same port and configuration

### Using the Terminal

#### WebSocket Terminal

1. **Start your project** first
2. **Click "Terminal"** on your project card
3. **Enter the terminal** - a real PTY (Pseudo-Terminal) is spawned
4. **Commands**: Type commands directly - they execute in the project directory
5. **Features**:
   - Real shell with command history
   - `cd`, `ls`, `pwd`, and all standard commands work
   - `Ctrl+C` to interrupt foreground processes
   - `Clear` to clear the screen
   - Resize the terminal using the resize control
   - Session terminates when you close it

#### Terminal Commands

- **Basic**: `ls`, `pwd`, `cd`, `mkdir`, `touch`
- **File operations**: `cat`, `echo >`, `mv`, `cp`, `rm`
- **Environment**: `printenv`, `export`, `echo $VAR`
- **Process**: `./main.py`, `python3 main.py`, `kill`, `kill -9`
- **System**: `df`, `free`, `uptime` (if privileges allow)

### Environment Variables

Per-project environment variables can be set and masked:

1. **Navigate to "Environment"** on your project
2. **Add a new variable**:
   - **Key**: Variable name (e.g., `DB_PASSWORD`)
   - **Value**: The variable value
   - **Secret**: Toggle to mask the value in API responses
3. **Save** - the variable is injected into the project's environment at start time
4. **Masking**: When `is_secret=true`, the value is masked in API responses (first/last chars visible, middle replaced with asterisks)

### File Manager

#### Browsing Files

1. **Click "Files"** on your project card
2. **Directory structure** is displayed with collapsible folders
3. **Navigate** through your project's files and directories

#### File Operations

| Operation | How-To |
|-----------|--------|
| **Read file** | Click on a file name to view its content (editor mode) |
| **Write/Edit** | Use the "Edit" button - opens an inline editor with undo/redo |
| **Create file** | "New file" - specify path and content |
| **Create folder** | "New folder" - specify directory name |
| **Rename** | Select file → "Rename" → enter new name |
| **Delete** | Select file → "Delete" → confirm |
| **Upload** | "Upload" button - select files from your device (drag & drop supported) |
| **Download** | Click download icon on any file |
| **ZIP create** | Select folder or file → "Zip" → download the archive |
| **ZIP extract** | Click on `.zip` file → "Extract" → files are extracted to current directory |

#### File Path Safety

- All paths are resolved relative to the project directory
- Path traversal attacks are prevented (automatic detection and blocking)
- ZIP extraction checks for zip-slip (member paths validated)
- Cannot delete or modify project root directory

### Package Management

#### Install Packages

1. **Navigate to "Packages"** on your project card
2. **Enter package name** (e.g., `requests`, `express`, `pandas`)
3. **Click "Install"** - the system detects your runtime and uses the appropriate package manager:
   - Python: `pip install {package}`
   - Node.js: `npm install {package}`
   - PHP: `composer install`
   - Others use appropriate managers
4. **Wait for installation** - progress is logged
5. **Package is available** - restart your project if needed

#### Uninstall Packages

1. **Navigate to "Packages"**
2. **Enter the package name** to remove
3. **Click "Uninstall"**
4. **System removes** the package and updates dependencies

#### Common Package Managers

| Runtime | Package Manager | Install Command | Deps File |
|---------|----------------|-----------------|-----------|
| **python** | pip | `pip install {pkg}` | `requirements.txt` |
| **node** | npm | `npm install {pkg}` | `package.json` |
| **php** | composer | `composer install` | `composer.json` |
| **go** | go | `go mod download` | `go.mod` |
| **rust** | cargo | `cargo build` | `Cargo.toml` |
| **ruby** | bundler | `bundle install` | `Gemfile` |

### Daily Points and Referral System

#### Claim Daily Rewards

1. **Navigate to "Daily Rewards"** or click the daily claim button
2. **Click "Claim Points"** - you receive 1 point (or configured amount)
3. **Daily limit**: One claim per 24 hours per user
4. **Preventing duplicates**: The system tracks your last claim timestamp and IP address
5. **Earnings added** to your leaderboard score

#### How Daily Claims Work

- Each user can claim once every 24 hours
- The system records:
  - Your user ID
  - Timestamp of claim
  - IP address (for duplicate detection)
  - User agent string
- If you try to claim again within 24 hours, you'll be told to wait
- After 24 hours from your last claim, you can claim again

#### Referral Codes

1. **Generate your code**: Go to "Referral" section or `POST /api/daily/referral/generate`
2. **Your unique code** is generated (8 characters, uppercase + digits)
3. **Share your code** with friends
4. **When friends use your code**:
   - They get a reward (configured points)
   - You get a referral reward (7 points by default)
   - Both counts are tracked on the leaderboard

#### Referral Rewards

- **For the referred user**: Points awarded upon code validation
- **For the referrer**: Additional points added to their leaderboard score
- **Tracking**: Both `referral_count` and `points` are updated on the leaderboard entry
- **No limit**: Refer as many users as you want

#### Viewing Your Referral Earnings

- **Leaderboard**: Shows your position, points, and referral count
- **Referral code page**: Shows your code, earnings, and who used it
- **Point history**: All transactions are recorded in the point ledger

#### Points Transaction History

- View all your points movements at "Point History"
- Each transaction shows:
  - Type: referral, daily claim, transfer
  - Amount of points
  - Description
  - Timestamp
  - Involved user IDs

## Broadcast/Announcements

### Receiving Broadcasts

- Admins can send announcements to all or selected users
- You'll receive in-app notifications for broadcasts
- Broadcast history is available in your profile

### Viewing Broadcasts

- Check the notifications bell/icon on your dashboard
- Historical broadcasts are stored and retrievable
- Selected target broadcasts only go to chosen users

## Account Settings

### Changing Your Password

1. Go to "Account Settings" or use the admin panel (if you're an admin)
2. Enter your current password and new password
3. The new password must be unique (not assigned to any other user)
4. Click "Change Password"
5. You'll be logged out and need to log in with the new password

### Suspended/Active Status

- **Active account**: Full access to all features
- **Suspended account**: Cannot log in, create projects, or claim rewards
- Suspension is typically administered by an admin
- Contact the administrator if you believe your account was suspended in error

### Deleting Your Account

- Account deletion is typically an admin function
- If you need your account deleted, contact an administrator
- All associated projects and data will be permanently removed
- This action cannot be undone

## Public Project Access

### Generated Public URLs

Each project gets a public URL when started:
- Format: `https://<your-domain>/apps/<public_slug>/`
- Or: `http://<your-ip>:<port>/` (local access)
- The URL serves the project's public-facing content

### Custom Domains

1. **Add custom domain** in project settings
2. **Verify domain** - the system will attempt to verify ownership
3. **SSL status** will show as `pending`, `active`, or `failed`
4. **DNS configuration** may be required at your domain registrar

### Project Visibility

- Projects are private by default (only you can access via your URL)
- Share the public URL with others to give them access
- Admin can make projects public or restrict access
- Custom domains can be verified for professional appearance

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| **Cannot start project** | Start command misconfigured | Check the start command for your runtime |
| **Terminal not opening** | Project not running or WebSocket blocked | Start the project, check browser WebSocket support |
| **Public URL returns 404** | No index file or wrong start command | Ensure `index.html` exists for static, or correct start command for runtimes |
| **File upload fails** | Size exceeds limit | Check `MAX_UPLOAD_MB` in `.env` or project settings |
| **Daily claim not working** | Already claimed today | Wait 24 hours from your last claim timestamp |
| **Referral code not working** | Code already used or expired | Generate a new code or use an active one |
| **Environment variables not applying** | Project not restarted after env change | Restart the project to apply new env vars |
| **CSS/JS not loading on public URL** | Asset paths are relative/absolute | Check your HTML/Runtime configuration for correct asset paths |

### Project Logs

- View project logs at `/api/projects/{id}/logs` or via the "Logs" button in the dashboard
- Logs include:
  - Start/stop events
  - Output from your application
  - Error messages and stack traces
  - Package installation output
  - Environment variable injection

### API Error Codes

- `200` - OK
- `400` - Bad request (invalid input)
- `401` - Unauthorized (not logged in)
- `403` - Forbidden (insufficient permissions)
- `404` - Not found (project, endpoint, or file)
- `413` - Payload too large (file too big)
- `422` - Unprocessable entity
- `500` - Internal server error
- `503` - Service unavailable (try restarting)

## Getting Help

- **Documentation**: This guide and the README.md
- **Logs**: Check `storage/logs/` directory for detailed error information
- **Community**: Check the project repository for issues and discussions
- **Admin**: For account-related issues, contact the platform administrator

### Emergency Contacts

- If you're locked out of your account, an admin can restore it
- If the platform is down, check the system logs and resource usage
- If Docker mode fails, switch to process mode in `.env`