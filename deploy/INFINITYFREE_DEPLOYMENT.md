# InfinityFree Deployment Guide for BODI HOSTING

## Overview
This guide explains how to deploy BODI HOSTING to InfinityFree's free PHP hosting service.

InfinityFree provides free PHP web hosting with MySQL database support. Since BODI HOSTING is built with Python/FastAPI, this deployment uses a PHP adapter approach - you'll host the PHP adapter script on InfinityFree while the backend logic runs elsewhere, or you'll use the static/PHP features of BODI HOSTING.

## Prerequisites
- InfinityFree account (sign up at infinityfree.com)
- BODI HOSTING backend running locally or on another host
- Database SQL export from your current deployment

## Step 1: Export Database

1. From your current BODI HOSTING instance, export the database:
   ```bash
   # Using the built-in export feature or phpMyAdmin
   # The database is located at backend/bodi.db (SQLite)

   # Export using sqlite3 (if available):
   sqlite3 backend/bodi.db .dump > bodi_sqlite_dump.sql

   # Or use the provided SQL export script
   ```

2. Important tables to preserve:
   - `users` - user accounts and credentials
   - `projects` - project definitions
   - `referral_codes` - referral system
   - `daily_claims` - daily points system
   - `point_transactions` - points ledger
   - `leaderboard_entries` - referral leaderboard
   - `session_tokens` - user sessions
   - `audit_logs` - activity tracking

## Step 2: Create InfinityFree PHP Adapter

InfinityFree requires PHP-based hosting. Create a PHP entry point that delegates to your backend:

```php
<!-- infinityfree/index.php -->
<?php
// BODI HOSTING InfinityFree Adapter
// This file proxies API requests to your backend host

$backend_url = 'http://YOUR_BACKEND_HOST:8000';

// Handle API routes
$request_uri = $_SERVER['REQUEST_URI'];
$method = $_SERVER['REQUEST_METHOD'];

// Proxy API requests to backend
if (preg_match('#^/api/(\w+)#', $request_uri, $matches)) {
    $endpoint = $matches[1];
    $target_url = $backend_url . $request_uri;

    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $target_url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);

    // Copy headers
    foreach (getallheaders() as $name => $value) {
        if (strtolower($name) !== 'host') {
            curl_setopt($ch, CURLOPT_HEADER, false);
            curl_setopt($ch, CURLOPT_ADDHEADER, "$name: $value");
        }
    }

    $result = curl_exec($ch);
    $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    header('Content-Type: application/json');
    http_response_code($http_code);
    echo $result;
    exit;
}

// Serve static files from the project directory
$path = __DIR__ . $_REQUEST['path'] ?? '/index.html';
if (is_file($path)) {
    readfile($path);
    exit;
}

// Default 404
header('HTTP/1.1 404 Not Found');
echo json_encode(['error' => 'Not found']);
```

## Step 3: Database Configuration on InfinityFree

1. **Create MySQL Database:**
   - Go to InfinityFree control panel
   - Navigate to MySQL Database Wizard
   - Create a database name (e.g., `bodi_hosting_db`)
   - Set a database username and password
   - Note the hostname (usually `sql304.infinityfree.com`)

2. **Import Database:**
   - Use phpMyAdmin in the control panel
   - Import the exported SQL file
   - Ensure all tables and data are imported correctly

3. **Update Configuration:**
   - Edit the `.env` file with your InfinityFree database details:
   ```
   DATABASE_URL=mysql://username:password@host:3306/bodi_hosting_db
   ADMIN_USERNAME=admin
   PUBLIC_BASE_URL=https://your-infinityfree-url.com
   ```

## Step 4: File Structure for InfinityFree

```
public_html/ (InfinityFree web root)
├── index.php       <- Adapter script above
├── .htaccess       <- URL rewriting
├── config.php      <- Configuration loader
├── assets/         <- Static files (if any)
└── data/           <- Uploads directory (if writable)
```

## Step 5: .htaccess for URL Rewriting

```
Options -MultiViews
RewriteEngine On

# Rewrite all requests to index.php (except existing files)
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^(.*)$ index.php [QSA,L]

# Protect sensitive directories
<FilesMatch "^\.(htaccess|htpasswd|env|db)">
    Order Allow,Deny
    Deny from all
</FilesMatch>
```

## Step 6: PHP Configuration Requirements

Ensure your InfinityFree PHP settings meet these minimum requirements:

| Setting | Minimum Value |
|---------|--------------|
| PHP Version | 7.4 or higher |
| `post_max_size` | 50M |
| `upload_max_filesize` | 50M |
| `max_execution_time` | 300 |
| `max_input_time` | 300 |
| `memory_limit` | 128M |
| `allow_url_fopen` | On |
| `mbstring` extension | enabled |
| `pdo` extension | enabled |
| `mysqli` extension | enabled |

## Step 7: First Super Admin Setup

There is no default/hardcoded admin password and no public admin signup endpoint.

1. Configure `DATABASE_URL` in `.env` so the CLI uses the same database as the backend.
2. From the repository root, run the secure one-time setup (hidden password prompt, bcrypt hash):
   ```bash
   python3 scripts/setup_admin.py
   ```
3. If an admin already exists, the script refuses to run and changes no accounts.
4. Log in at `/login` with the password only, then open `/admin`.

## Step 8: Testing the Deployment

1. Visit `https://your-infinityfree-url.com`
2. Test admin login with your admin credentials
3. Test user registration and login
4. Create a test project
5. Verify daily points and referral system
6. Test broadcast/announcement functionality

## Step 9: Rollback / Migration

If you need to move back to your own hosting:

1. Export the MySQL database from InfinityFree
2. Update the `.env` file with your original database URL
3. Run alembic migrations to update the schema
4. Restart your backend server

## Limitations on InfinityFree

- No Docker support (process mode only)
- PHP-based execution (limited Python compatibility)
- Database connection must be from PHP or their MySQL host
- No raw socket access
- File upload limits apply (configured per account)
- Cron jobs available on premium plans only

## Need Help?

- InfinityFree Support: https://infinityfree.com/support/
- BODI HOSTING Documentation: README.md