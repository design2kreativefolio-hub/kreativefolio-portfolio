<?php
/**
 * Copy this file to database.php and fill in your own credentials.
 * database.php is git-ignored and must never be committed.
 */
return [
    'host' => getenv('DB_HOST') ?: 'localhost',
    'port' => getenv('DB_PORT') ?: '3306',
    'name' => getenv('DB_NAME') ?: 'your_database_name',
    'user' => getenv('DB_USER') ?: 'your_database_user',
    'pass' => getenv('DB_PASS') ?: '',
    'charset' => 'utf8mb4',
];
