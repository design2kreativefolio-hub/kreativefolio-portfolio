<?php

require_once __DIR__ . '/../helpers/auth.php';

class AuthController
{
    public function login(): void
    {
        $body = json_body();
        $email = trim((string) ($body['email'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if ($email === '' || $password === '') {
            json_error('Email and password are required');
        }

        $wait = login_lockout_seconds($email);
        if ($wait > 0) {
            header('Retry-After: ' . $wait);
            json_error('Too many failed attempts. Try again in ' . (int) ceil($wait / 60) . ' minute(s).', 429);
        }

        try {
            $stmt = db()->prepare('SELECT * FROM admins WHERE email = ? LIMIT 1');
            $stmt->execute([$email]);
            $admin = $stmt->fetch();
        } catch (Throwable $e) {
            json_error(
                'Database not ready. Check api/config/database.php, import schema-cpanel.sql, then visit /api/setup once.',
                503
            );
        }

        if (!$admin || !password_verify($password, $admin['password_hash'])) {
            login_record_failure($email);
            json_error('Invalid credentials', 401);
        }
        login_clear_failures($email);

        try {
            // Drop expired sessions on every login so the table never grows unbounded.
            db()->prepare('DELETE FROM admin_tokens WHERE expires_at < ?')->execute([date('Y-m-d H:i:s')]);

            $token = bin2hex(random_bytes(32));
            $expires = date('Y-m-d H:i:s', time() + SESSION_SECONDS);

            $ins = db()->prepare('INSERT INTO admin_tokens (admin_id, token, expires_at) VALUES (?, ?, ?)');
            $ins->execute([(int) $admin['id'], token_hash($token), $expires]);
        } catch (Throwable $e) {
            json_error('Could not create login session. Check MySQL is running.', 500);
        }

        json_response([
            'token' => $token,
            'expires_at' => $expires,
            'admin' => $this->publicAdmin($admin),
        ]);
    }

    public function me(): void
    {
        $admin = require_admin();
        json_response(['admin' => $this->publicAdmin($admin)]);
    }

    public function logout(): void
    {
        $token = bearer_token();
        if ($token) {
            db()->prepare('DELETE FROM admin_tokens WHERE token = ?')->execute([token_hash($token)]);
        }
        json_response(['message' => 'Logged out']);
    }

    public function users(): void
    {
        require_admin();
        $rows = db()->query(
            'SELECT id, name, email, created_at FROM admins ORDER BY id ASC'
        )->fetchAll();

        $users = array_map(fn ($row) => $this->publicAdmin($row), $rows);
        json_response(['users' => $users]);
    }

    public function createUser(): void
    {
        require_admin();
        $body = json_body();

        $name = trim((string) ($body['name'] ?? ''));
        $email = strtolower(trim((string) ($body['email'] ?? '')));
        $password = (string) ($body['password'] ?? '');

        if ($name === '' || $email === '' || $password === '') {
            json_error('Name, email, and password are required');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_error('Enter a valid email address');
        }
        if (strlen($password) < MIN_PASSWORD_LENGTH) {
            json_error('Password must be at least ' . MIN_PASSWORD_LENGTH . ' characters');
        }

        $exists = db()->prepare('SELECT id FROM admins WHERE email = ? LIMIT 1');
        $exists->execute([$email]);
        if ($exists->fetch()) {
            json_error('An account with this email already exists');
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = db()->prepare('INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)');
        $stmt->execute([$name, $email, $hash]);

        $id = (int) db()->lastInsertId();
        json_response([
            'message' => 'User created',
            'user' => [
                'id' => $id,
                'name' => $name,
                'email' => $email,
            ],
        ], 201);
    }

    public function updateUser(): void
    {
        $current = require_admin();
        $body = json_body();
        $id = (int) ($_GET['id'] ?? ($body['id'] ?? 0));

        if ($id <= 0) {
            json_error('User id is required');
        }

        $stmt = db()->prepare('SELECT * FROM admins WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $user = $stmt->fetch();
        if (!$user) {
            json_error('User not found', 404);
        }

        $name = array_key_exists('name', $body) ? trim((string) $body['name']) : $user['name'];
        $email = array_key_exists('email', $body)
            ? strtolower(trim((string) $body['email']))
            : $user['email'];

        if ($name === '' || $email === '') {
            json_error('Name and email are required');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_error('Enter a valid email address');
        }

        $dup = db()->prepare('SELECT id FROM admins WHERE email = ? AND id <> ? LIMIT 1');
        $dup->execute([$email, $id]);
        if ($dup->fetch()) {
            json_error('An account with this email already exists');
        }

        $upd = db()->prepare('UPDATE admins SET name = ?, email = ? WHERE id = ?');
        $upd->execute([$name, $email, $id]);

        // Optional password reset by another admin (or self without current check when new_password set alone via update)
        $newPassword = (string) ($body['new_password'] ?? '');
        if ($newPassword !== '') {
            if (strlen($newPassword) < MIN_PASSWORD_LENGTH) {
                json_error('Password must be at least ' . MIN_PASSWORD_LENGTH . ' characters');
            }
            $hash = password_hash($newPassword, PASSWORD_DEFAULT);
            db()->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')->execute([$hash, $id]);
            db()->prepare('DELETE FROM admin_tokens WHERE admin_id = ?')->execute([$id]);
        }

        $fresh = db()->prepare('SELECT id, name, email, created_at FROM admins WHERE id = ? LIMIT 1');
        $fresh->execute([$id]);
        $updated = $fresh->fetch();

        json_response([
            'message' => 'User updated',
            'user' => $this->publicAdmin($updated),
            'self' => (int) $current['id'] === $id,
        ]);
    }

    public function changePassword(): void
    {
        $admin = require_admin();
        $body = json_body();

        $currentPassword = (string) ($body['current_password'] ?? '');
        $newPassword = (string) ($body['new_password'] ?? '');

        if ($currentPassword === '' || $newPassword === '') {
            json_error('Current password and new password are required');
        }
        if (strlen($newPassword) < MIN_PASSWORD_LENGTH) {
            json_error('New password must be at least ' . MIN_PASSWORD_LENGTH . ' characters');
        }

        $stmt = db()->prepare('SELECT * FROM admins WHERE id = ? LIMIT 1');
        $stmt->execute([(int) $admin['id']]);
        $row = $stmt->fetch();
        if (!$row || !password_verify($currentPassword, $row['password_hash'])) {
            json_error('Current password is incorrect', 401);
        }

        $hash = password_hash($newPassword, PASSWORD_DEFAULT);
        db()->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')
            ->execute([$hash, (int) $admin['id']]);

        // Keep current session; drop other sessions
        $token = bearer_token();
        if ($token) {
            db()->prepare('DELETE FROM admin_tokens WHERE admin_id = ? AND token <> ?')
                ->execute([(int) $admin['id'], token_hash($token)]);
        }

        json_response(['message' => 'Password updated']);
    }

    public function deleteUser(): void
    {
        $current = require_admin();
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('User id is required');
        }
        if ((int) $current['id'] === $id) {
            json_error('You cannot delete your own account while signed in');
        }

        $count = (int) db()->query('SELECT COUNT(*) FROM admins')->fetchColumn();
        if ($count <= 1) {
            json_error('At least one admin account is required');
        }

        $stmt = db()->prepare('DELETE FROM admins WHERE id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() < 1) {
            json_error('User not found', 404);
        }

        json_response(['message' => 'User deleted']);
    }

    private function publicAdmin(array $admin): array
    {
        $out = [
            'id' => (int) $admin['id'],
            'name' => $admin['name'],
            'email' => $admin['email'],
        ];
        if (!empty($admin['created_at'])) {
            $out['created_at'] = $admin['created_at'];
        }
        return $out;
    }
}
