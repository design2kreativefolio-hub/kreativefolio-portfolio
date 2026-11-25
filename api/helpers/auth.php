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
        $stmt->execute([$token]);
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
    $stmt->execute([$token]);
    $admin = $stmt->fetch();

    if (!$admin) {
        json_error('Unauthorized', 401);
    }

    if (strtotime($admin['expires_at']) < time()) {
        db()->prepare('DELETE FROM admin_tokens WHERE token = ?')->execute([$token]);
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
