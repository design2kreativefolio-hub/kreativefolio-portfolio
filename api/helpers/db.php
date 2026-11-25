<?php

function db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $config = require __DIR__ . '/../config/database.php';
    $local = __DIR__ . '/../config/database.local.php';
    if (is_file($local)) {
        $config = array_merge($config, require $local);
    }

    $dir = __DIR__ . '/../data';
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $sqliteFlag = $dir . '/.use-sqlite';
    $host = (string) ($config['host'] ?? 'localhost');
    $hosts = $host === 'localhost' || $host === '127.0.0.1'
        ? ['localhost', '127.0.0.1']
        : [$host];
    $pdoOptions = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_TIMEOUT => 5,
    ];

    // Local dev (serve.bat sets KF_LOCAL=1): always use the local SQLite file, never touch cPanel MySQL.
    $forceLocal = getenv('KF_LOCAL') === '1';

    foreach ($forceLocal || is_file($sqliteFlag) ? [] : $hosts as $tryHost) {
        try {
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=%s',
                $tryHost,
                $config['port'] ?? '3306',
                $config['name'] ?? 'vue_app',
                $config['charset'] ?? 'utf8mb4'
            );
            $pdo = new PDO($dsn, $config['user'] ?? 'root', $config['pass'] ?? '', $pdoOptions);
            ensure_case_studies($pdo);
            return $pdo;
        } catch (Throwable $e) {
            $message = $e->getMessage();
            error_log('MySQL connection/setup failed (' . $tryHost . '): ' . $message);
            if (stripos($message, 'Unknown database') !== false) {
                try {
                    $rootDsn = sprintf(
                        'mysql:host=%s;port=%s;charset=%s',
                        $tryHost,
                        $config['port'] ?? '3306',
                        $config['charset'] ?? 'utf8mb4'
                    );
                    $root = new PDO($rootDsn, $config['user'] ?? 'root', $config['pass'] ?? '', $pdoOptions);
                    $name = preg_replace('/[^a-zA-Z0-9_]/', '', (string) ($config['name'] ?? 'vue_app')) ?: 'vue_app';
                    $root->exec("CREATE DATABASE IF NOT EXISTS `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
                    $pdo = new PDO($dsn, $config['user'] ?? 'root', $config['pass'] ?? '', $pdoOptions);
                    ensure_app_schema($pdo);
                    ensure_case_studies($pdo);
                    return $pdo;
                } catch (Throwable $ignored) {
                    // try next host / sqlite
                }
            }
        }
    }

    // SQLite is for local development only (serve.bat sets KF_LOCAL=1). On the live server a failed
    // MySQL connection must be an error, never a silent switch to an empty database with default logins.
    if (!$forceLocal && !is_file($sqliteFlag)) {
        throw new RuntimeException('Database connection failed. Check api/config/database.php and the server error log.');
    }
    $file = $dir . '/app.sqlite';
    $pdo = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA foreign_keys = ON');
    ensure_app_schema($pdo);
    ensure_case_studies($pdo);
    return $pdo;
}

function db_driver(): string
{
    return (string) db()->getAttribute(PDO::ATTR_DRIVER_NAME);
}

function db_upsert_setting(string $key, string $value): void
{
    if (db_driver() === 'sqlite') {
        db()->prepare(
            'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)
             ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value'
        )->execute([$key, $value]);
        return;
    }

    db()->prepare(
        'INSERT INTO site_settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'
    )->execute([$key, $value]);
}

function ensure_app_schema(PDO $pdo): void
{
    $driver = (string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);

    if ($driver === 'sqlite') {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS admins (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(120) NOT NULL,
                email VARCHAR(190) NOT NULL UNIQUE,
                password_hash VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS admin_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                admin_id INTEGER NOT NULL,
                token VARCHAR(80) NOT NULL UNIQUE,
                expires_at DATETIME NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
            )'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS portfolio_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug VARCHAR(160) NOT NULL UNIQUE,
                title VARCHAR(200) NOT NULL,
                category VARCHAR(80) NOT NULL DEFAULT \'Branding\',
                tags TEXT NULL,
                summary TEXT NULL,
                content TEXT NULL,
                image VARCHAR(500) NULL,
                gallery TEXT NULL,
                seo_title VARCHAR(200) NULL,
                seo_description VARCHAR(320) NULL,
                seo_keywords VARCHAR(320) NULL,
                is_featured INTEGER NOT NULL DEFAULT 0,
                sort_order INTEGER NOT NULL DEFAULT 0,
                is_published INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS site_settings (
                setting_key VARCHAR(120) PRIMARY KEY,
                setting_value TEXT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )'
        );
    } else {
        $sqlFile = __DIR__ . '/../sql/schema.sql';
        if (is_file($sqlFile)) {
            $sql = (string) file_get_contents($sqlFile);
            foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
                if ($statement === '' || str_starts_with($statement, '--')) {
                    continue;
                }
                try {
                    $pdo->exec($statement);
                } catch (Throwable $e) {
                    // schema may already exist
                }
            }
        }
    }

    $count = (int) $pdo->query('SELECT COUNT(*) FROM admins')->fetchColumn();
    if ($count === 0) {
        $hash = password_hash('admin123', PASSWORD_DEFAULT);
        $pdo->prepare('INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)')
            ->execute(['Kreativefolio Admin', 'admin@kreativefolio.com', $hash]);
    }

    $portfolioCount = (int) $pdo->query('SELECT COUNT(*) FROM portfolio_items')->fetchColumn();
    if ($portfolioCount === 0) {
        seed_sqlite_portfolio($pdo);
    }
}

function seed_sqlite_portfolio(PDO $pdo): void
{
    $path = __DIR__ . '/../data/portfolio_seed.json';
    if (!is_file($path)) {
        return;
    }
    $items = json_decode((string) file_get_contents($path), true);
    if (!is_array($items)) {
        return;
    }
    $stmt = $pdo->prepare(
        'INSERT INTO portfolio_items
        (slug, title, category, tags, summary, content, image, gallery, seo_title, seo_description, is_featured, sort_order, is_published)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
    );
    foreach ($items as $i => $item) {
        $slug = trim((string) ($item['slug'] ?? ''));
        $title = trim((string) ($item['title'] ?? ''));
        if ($slug === '' || $title === '') {
            continue;
        }
        $tags = $item['tags'] ?? [];
        $gallery = $item['gallery'] ?? [];
        $summary = (string) ($item['summary'] ?? '');
        $stmt->execute([
            $slug,
            $title,
            trim((string) ($item['category'] ?? 'Branding')) ?: 'Branding',
            json_encode(array_values(is_array($tags) ? $tags : [])),
            $summary,
            (string) ($item['content'] ?? ''),
            (string) ($item['image'] ?? ''),
            json_encode(array_values(is_array($gallery) ? $gallery : [])),
            $title . ' | Kreativefolio',
            $summary,
            !empty($item['is_featured']) ? 1 : 0,
            (int) ($item['sort_order'] ?? ($i + 1)),
        ]);
    }
}

function ensure_case_studies(PDO $pdo): void
{
    static $ready = false;
    if ($ready) {
        return;
    }
    $ready = true;

    $driver = (string) $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    if ($driver === 'sqlite') {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS case_sections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category VARCHAR(80) NOT NULL UNIQUE,
                title VARCHAR(160) NOT NULL,
                intro TEXT NULL,
                sort_order INTEGER NOT NULL DEFAULT 0
            )'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS case_studies (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug VARCHAR(160) NOT NULL UNIQUE,
                title VARCHAR(200) NOT NULL,
                headline VARCHAR(300) NULL,
                category VARCHAR(80) NOT NULL,
                summary TEXT NULL,
                result VARCHAR(240) NULL,
                stats TEXT NULL,
                facts TEXT NULL,
                content TEXT NULL,
                image VARCHAR(500) NULL,
                seo_title VARCHAR(200) NULL,
                seo_description VARCHAR(320) NULL,
                seo_keywords VARCHAR(320) NULL,
                sort_order INTEGER NOT NULL DEFAULT 0,
                is_published INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )'
        );
    } else {
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS case_sections (
                id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                category VARCHAR(80) NOT NULL,
                title VARCHAR(160) NOT NULL,
                intro TEXT NULL,
                sort_order INT NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                UNIQUE KEY case_sections_category_unique (category)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS case_studies (
                id INT UNSIGNED NOT NULL AUTO_INCREMENT,
                slug VARCHAR(160) NOT NULL,
                title VARCHAR(200) NOT NULL,
                headline VARCHAR(300) NULL,
                category VARCHAR(80) NOT NULL,
                summary TEXT NULL,
                result VARCHAR(240) NULL,
                stats LONGTEXT NULL,
                facts LONGTEXT NULL,
                content LONGTEXT NULL,
                image VARCHAR(500) NULL,
                seo_title VARCHAR(200) NULL,
                seo_description VARCHAR(320) NULL,
                seo_keywords VARCHAR(320) NULL,
                sort_order INT NOT NULL DEFAULT 0,
                is_published TINYINT(1) NOT NULL DEFAULT 1,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY case_studies_slug_unique (slug)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );
    }

    // Custom HTML block columns (added after the first release).
    if ($driver === 'sqlite') {
        $have = array_column($pdo->query('PRAGMA table_info(case_studies)')->fetchAll(), 'name');
        if (!in_array('custom_html', $have, true)) {
            $pdo->exec('ALTER TABLE case_studies ADD COLUMN custom_html TEXT NULL');
        }
        if (!in_array('use_custom_html', $have, true)) {
            $pdo->exec('ALTER TABLE case_studies ADD COLUMN use_custom_html INTEGER NOT NULL DEFAULT 0');
        }
    } else {
        if (!$pdo->query("SHOW COLUMNS FROM case_studies LIKE 'custom_html'")->fetch()) {
            $pdo->exec('ALTER TABLE case_studies ADD COLUMN custom_html LONGTEXT NULL');
        }
        if (!$pdo->query("SHOW COLUMNS FROM case_studies LIKE 'use_custom_html'")->fetch()) {
            $pdo->exec('ALTER TABLE case_studies ADD COLUMN use_custom_html TINYINT(1) NOT NULL DEFAULT 0');
        }
    }

    $sections = (int) $pdo->query('SELECT COUNT(*) FROM case_sections')->fetchColumn();
    $items = (int) $pdo->query('SELECT COUNT(*) FROM case_studies')->fetchColumn();
    if ($sections === 0 && $items === 0) {
        seed_case_studies($pdo);
    }
}

function seed_case_studies(PDO $pdo): void
{
    $path = __DIR__ . '/../data/case_studies_seed.php';
    if (!is_file($path)) {
        return;
    }
    $data = require $path;
    if (!is_array($data)) {
        return;
    }

    $pdo->beginTransaction();
    try {
        $sectionStmt = $pdo->prepare(
            'INSERT INTO case_sections (category, title, intro, sort_order) VALUES (?, ?, ?, ?)'
        );
        foreach ($data['sections'] ?? [] as $section) {
            $category = trim((string) ($section['category'] ?? ''));
            $title = trim((string) ($section['title'] ?? ''));
            if ($category === '' || $title === '') {
                continue;
            }
            $sectionStmt->execute([
                $category,
                $title,
                trim((string) ($section['intro'] ?? '')),
                (int) ($section['sort_order'] ?? 0),
            ]);
        }

        $itemStmt = $pdo->prepare(
            'INSERT INTO case_studies
            (slug, title, headline, category, summary, result, stats, facts, content, image, seo_title, seo_description, seo_keywords, sort_order, is_published)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
        );
        foreach ($data['items'] ?? [] as $i => $item) {
            $slug = trim((string) ($item['slug'] ?? ''));
            $title = trim((string) ($item['title'] ?? ''));
            if ($slug === '' || $title === '') {
                continue;
            }
            $summary = trim((string) ($item['summary'] ?? ''));
            $itemStmt->execute([
                $slug,
                $title,
                trim((string) ($item['headline'] ?? '')),
                trim((string) ($item['category'] ?? '')) ?: 'Case study',
                $summary,
                trim((string) ($item['result'] ?? '')),
                json_encode(array_values(is_array($item['stats'] ?? null) ? $item['stats'] : [])),
                json_encode(array_values(is_array($item['facts'] ?? null) ? $item['facts'] : [])),
                (string) ($item['content'] ?? ''),
                trim((string) ($item['image'] ?? '')),
                trim((string) ($item['seo_title'] ?? ($title . ' Case Study | Kreativefolio'))),
                trim((string) ($item['seo_description'] ?? $summary)),
                trim((string) ($item['seo_keywords'] ?? '')),
                (int) ($item['sort_order'] ?? ($i + 1)),
            ]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
