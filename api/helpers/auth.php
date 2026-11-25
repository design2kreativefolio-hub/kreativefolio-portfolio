<?php

function json_body(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

const MIN_PASSWORD_LENGTH = 10;
const SESSION_SECONDS = 60 * 60 * 24; // 24 hours
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60;

/** Only a SHA-256 hash of a session token is stored, so a database leak cannot be replayed as logins. */
function token_hash(string $token): string
{
    return hash('sha256', $token);
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
}

function ensure_login_attempts(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo = db();
    if ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') {
        $pdo->exec('CREATE TABLE IF NOT EXISTS login_attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            ip VARCHAR(45) NOT NULL,
            email VARCHAR(190) NOT NULL,
            created_at INTEGER NOT NULL
        )');
    } else {
        $pdo->exec('CREATE TABLE IF NOT EXISTS login_attempts (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            ip VARCHAR(45) NOT NULL,
            email VARCHAR(190) NOT NULL,
            created_at INT UNSIGNED NOT NULL,
            PRIMARY KEY (id),
            KEY login_attempts_ip (ip, created_at),
            KEY login_attempts_email (email, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
}

/** Seconds the caller must wait, or 0 when another attempt is allowed. */
function login_lockout_seconds(string $email): int
{
    ensure_login_attempts();
    $since = time() - LOGIN_WINDOW_SECONDS;
    db()->prepare('DELETE FROM login_attempts WHERE created_at < ?')->execute([$since]);
    foreach ([['ip', client_ip()], ['email', strtolower($email)]] as [$col, $val]) {
        $stmt = db()->prepare("SELECT COUNT(*), MIN(created_at) FROM login_attempts WHERE $col = ? AND created_at >= ?");
        $stmt->execute([$val, $since]);
        [$count, $oldest] = array_map('intval', $stmt->fetch(PDO::FETCH_NUM));
        if ($count >= LOGIN_MAX_FAILURES) {
            return max(1, $oldest + LOGIN_WINDOW_SECONDS - time());
        }
    }
    return 0;
}

function login_record_failure(string $email): void
{
    ensure_login_attempts();
    db()->prepare('INSERT INTO login_attempts (ip, email, created_at) VALUES (?, ?, ?)')
        ->execute([client_ip(), strtolower(substr($email, 0, 190)), time()]);
}

function login_clear_failures(string $email): void
{
    ensure_login_attempts();
    db()->prepare('DELETE FROM login_attempts WHERE ip = ? OR email = ?')->execute([client_ip(), strtolower($email)]);
}

function bearer_token(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/Bearer\s+(\S+)/i', $header, $m)) {
        return $m[1];
    }
    return null;
}

/** True only for a valid, unexpired admin session (bearer_token() alone just means a header was sent). */
function is_admin_request(): bool
{
    $token = bearer_token();
    if (!$token) {
        return false;
    }
    try {
        $stmt = db()->prepare('SELECT expires_at FROM admin_tokens WHERE token = ? LIMIT 1');
        $stmt->execute([token_hash($token)]);
        $expires = $stmt->fetchColumn();
    } catch (Throwable $e) {
        return false;
    }
    return $expires && strtotime((string) $expires) >= time();
}

function require_admin(): array
{
    $token = bearer_token();
    if (!$token) {
        json_error('Unauthorized', 401);
    }

    $stmt = db()->prepare(
        'SELECT a.id, a.name, a.email, t.expires_at
         FROM admin_tokens t
         INNER JOIN admins a ON a.id = t.admin_id
         WHERE t.token = ?
         LIMIT 1'
    );
    $stmt->execute([token_hash($token)]);
    $admin = $stmt->fetch();

    if (!$admin) {
        json_error('Unauthorized', 401);
    }

    if (strtotime($admin['expires_at']) < time()) {
        db()->prepare('DELETE FROM admin_tokens WHERE token = ?')->execute([token_hash($token)]);
        json_error('Session expired', 401);
    }

    return $admin;
}

function slugify(string $text): string
{
    $text = strtolower(trim($text));
    $text = preg_replace('/[^a-z0-9]+/', '-', $text) ?: 'item';
    return trim($text, '-') ?: 'item';
}

function upload_dir(string $folder = 'portfolio'): string
{
    $folder = preg_replace('/[^a-z0-9_-]/i', '', $folder) ?: 'portfolio';
    $dir = dirname(__DIR__) . '/uploads/' . $folder;
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    return $dir;
}

function public_upload_url(string $filename, string $folder = 'portfolio'): string
{
    $folder = preg_replace('/[^a-z0-9_-]/i', '', $folder) ?: 'portfolio';
    return '/api/uploads/' . $folder . '/' . ltrim($filename, '/');
}
