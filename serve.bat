@echo off
REM Local development server (NOT for cPanel). Uses local SQLite, leaves live config untouched.
cd /d "%~dp0"
set KF_LOCAL=1
php -d extension=pdo_sqlite -d extension=sqlite3 -d upload_max_filesize=16M -d post_max_size=40M -S localhost:8080 router.php
