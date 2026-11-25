<?php

class SetupController
{
    public function run(): void
    {
        try {
            $pdo = db();
        } catch (Throwable $e) {
            json_error('Database connection failed. Edit api/config/database.php (name, user, pass), then import schema-cpanel.sql.', 500);
        }

        $createdAdmin = false;
        $count = (int) $pdo->query('SELECT COUNT(*) FROM admins')->fetchColumn();
        $email = 'admin@kreativefolio.com';
        // Random one-time password, shown once in this response (never a guessable default).
        $password = rtrim(strtr(base64_encode(random_bytes(12)), '+/', '-_'), '=');

        if ($count === 0) {
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare('INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)');
            $stmt->execute(['Kreativefolio Admin', $email, $hash]);
            $createdAdmin = true;
        }

        $forcePortfolio = isset($_GET['force_portfolio']) && $_GET['force_portfolio'] !== '0';
        if ($forcePortfolio) {
            // Re-seeding deletes every portfolio item, so it must never be public.
            require_once __DIR__ . '/../helpers/auth.php';
            require_admin();
        }
        $seededPortfolio = $this->seedPortfolio($pdo, $forcePortfolio);

        json_response([
            'status' => $createdAdmin ? 'created' : 'ready',
            'message' => $createdAdmin
                ? 'Admin created. Change password after first login.'
                : 'Admin already exists. Login at /admin',
            'email' => $email,
            'password' => $createdAdmin ? $password : null,
            'login' => '/admin',
            'portfolio_seeded' => $seededPortfolio,
        ]);
    }

    private function seedPortfolio(PDO $pdo, bool $force = false): int
    {
        $existing = (int) $pdo->query('SELECT COUNT(*) FROM portfolio_items')->fetchColumn();
        if ($existing > 0 && !$force) {
            return 0;
        }

        $path = __DIR__ . '/../data/portfolio_seed.json';
        if (!is_file($path)) {
            return 0;
        }

        $items = json_decode((string) file_get_contents($path), true);
        if (!is_array($items) || !$items) {
            return 0;
        }

        // Ensure gallery column exists before insert
        try {
            $col = $pdo->query("SHOW COLUMNS FROM portfolio_items LIKE 'gallery'")->fetch();
            if (!$col) {
                $pdo->exec('ALTER TABLE portfolio_items ADD COLUMN gallery LONGTEXT NULL AFTER image');
            }
        } catch (Throwable $e) {
            // continue — inserts without gallery still work if column missing
        }

        if ($force && $existing > 0) {
            $pdo->exec('DELETE FROM portfolio_items');
        }

        $stmt = $pdo->prepare(
            'INSERT INTO portfolio_items
            (slug, title, category, tags, summary, content, image, gallery, seo_title, seo_description, is_featured, sort_order, is_published)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
        );

        $n = 0;
        foreach ($items as $item) {
            $slug = trim((string) ($item['slug'] ?? ''));
            $title = trim((string) ($item['title'] ?? ''));
            if ($slug === '' || $title === '') {
                continue;
            }

            $tags = $item['tags'] ?? [];
            if (!is_array($tags)) {
                $tags = [];
            }
            $gallery = $item['gallery'] ?? [];
            if (!is_array($gallery)) {
                $gallery = [];
            }
            $summary = (string) ($item['summary'] ?? '');
            $image = (string) ($item['image'] ?? '');

            $stmt->execute([
                $slug,
                $title,
                trim((string) ($item['category'] ?? 'Branding')) ?: 'Branding',
                json_encode(array_values($tags)),
                $summary,
                (string) ($item['content'] ?? ''),
                $image,
                json_encode(array_values($gallery)),
                $title . ' | Kreativefolio',
                $summary,
                !empty($item['is_featured']) ? 1 : 0,
                (int) ($item['sort_order'] ?? $n + 1),
            ]);
            $n++;
        }

        return $n;
    }
}
