<?php

require_once __DIR__ . '/../helpers/auth.php';

class PortfolioController
{
    public function index(): void
    {
        $items = [];
        try {
            $this->ensureGalleryColumn();
            $publishedOnly = !is_admin_request() || isset($_GET['public']);
            $sql = 'SELECT * FROM portfolio_items';
            if ($publishedOnly) {
                $sql .= ' WHERE is_published = 1';
            }
            $sql .= ' ORDER BY sort_order ASC, id DESC';
            $rows = db()->query($sql)->fetchAll();
            $items = array_map([$this, 'format'], $rows);
        } catch (Throwable $e) {
            $items = [];
        }

        if (!$items) {
            $items = $this->seedItems();
        }

        $categories = [];
        foreach ($items as $item) {
            $category = trim((string) ($item['category'] ?? ''));
            if ($category !== '' && !in_array($category, $categories, true)) {
                $categories[] = $category;
            }
        }
        json_response([
            'items' => $items,
            'categories' => $categories,
        ]);
    }

    public function show(): void
    {
        $id = (int) ($_GET['id'] ?? 0);
        $slug = trim((string) ($_GET['slug'] ?? ''));
        $row = null;

        try {
            $this->ensureGalleryColumn();
            if ($id > 0) {
                $stmt = db()->prepare('SELECT * FROM portfolio_items WHERE id = ? LIMIT 1');
                $stmt->execute([$id]);
                $row = $stmt->fetch();
            } elseif ($slug !== '') {
                $stmt = db()->prepare('SELECT * FROM portfolio_items WHERE slug = ? LIMIT 1');
                $stmt->execute([$slug]);
                $row = $stmt->fetch();
            } else {
                json_error('Missing id or slug');
            }
        } catch (Throwable $e) {
            $row = null;
        }

        if ($row) {
            if ((int) $row['is_published'] !== 1 && (!is_admin_request() || isset($_GET['public']))) {
                json_error('Portfolio item not found', 404);
            }
            json_response(['item' => $this->format($row)]);
        }

        $seed = $this->seedItems();
        foreach ($seed as $item) {
            if (($slug !== '' && $item['slug'] === $slug) || ($id > 0 && (int) ($item['id'] ?? 0) === $id)) {
                json_response(['item' => $item]);
            }
        }

        json_error('Portfolio item not found', 404);
    }

    public function store(): void
    {
        require_admin();
        $this->ensureGalleryColumn();
        $body = json_body();
        $title = trim((string) ($body['title'] ?? ''));
        if ($title === '') {
            json_error('Title is required');
        }

        $slug = trim((string) ($body['slug'] ?? ''));
        if ($slug === '') {
            $slug = slugify($title);
        } else {
            $slug = slugify($slug);
        }

        $slug = $this->uniqueSlug($slug);
        $tags = $this->normalizeTags($body['tags'] ?? []);
        $gallery = $this->normalizeGallery($body['gallery'] ?? []);

        $stmt = db()->prepare(
            'INSERT INTO portfolio_items
            (slug, title, category, tags, summary, content, image, gallery, seo_title, seo_description, seo_keywords, is_featured, sort_order, is_published, video_url)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );

        $stmt->execute([
            $slug,
            $title,
            trim((string) ($body['category'] ?? 'Branding')) ?: 'Branding',
            json_encode($tags),
            trim((string) ($body['summary'] ?? '')),
            (string) ($body['content'] ?? ''),
            trim((string) ($body['image'] ?? '')),
            json_encode($gallery),
            trim((string) ($body['seo_title'] ?? '')),
            trim((string) ($body['seo_description'] ?? '')),
            trim((string) ($body['seo_keywords'] ?? '')),
            !empty($body['is_featured']) ? 1 : 0,
            (int) ($body['sort_order'] ?? 0),
            $this->statusValue($body, 1),
            trim((string) ($body['video_url'] ?? '')),
        ]);

        $id = (int) db()->lastInsertId();
        $row = db()->query('SELECT * FROM portfolio_items WHERE id = ' . $id)->fetch();
        json_response(['item' => $this->format($row)], 201);
    }

    public function update(): void
    {
        require_admin();
        $this->ensureGalleryColumn();
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }

        $stmt = db()->prepare('SELECT * FROM portfolio_items WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_error('Portfolio item not found', 404);
        }

        $body = json_body();
        $title = trim((string) ($body['title'] ?? $existing['title']));
        $slug = trim((string) ($body['slug'] ?? $existing['slug']));
        $slug = slugify($slug);
        $slug = $this->uniqueSlug($slug, $id);
        $tags = $this->normalizeTags($body['tags'] ?? json_decode($existing['tags'] ?: '[]', true));
        $gallery = array_key_exists('gallery', $body)
            ? $this->normalizeGallery($body['gallery'])
            : $this->normalizeGallery(json_decode($existing['gallery'] ?? '[]', true));

        $upd = db()->prepare(
            'UPDATE portfolio_items SET
              slug = ?, title = ?, category = ?, tags = ?, summary = ?, content = ?, image = ?, gallery = ?,
              seo_title = ?, seo_description = ?, seo_keywords = ?, is_featured = ?, sort_order = ?, is_published = ?, video_url = ?
             WHERE id = ?'
        );

        $upd->execute([
            $slug,
            $title,
            trim((string) ($body['category'] ?? $existing['category'])) ?: 'Branding',
            json_encode($tags),
            trim((string) ($body['summary'] ?? $existing['summary'])),
            (string) ($body['content'] ?? $existing['content']),
            trim((string) ($body['image'] ?? $existing['image'])),
            json_encode($gallery),
            trim((string) ($body['seo_title'] ?? $existing['seo_title'])),
            trim((string) ($body['seo_description'] ?? $existing['seo_description'])),
            trim((string) ($body['seo_keywords'] ?? $existing['seo_keywords'])),
            array_key_exists('is_featured', $body) ? (!empty($body['is_featured']) ? 1 : 0) : (int) $existing['is_featured'],
            array_key_exists('sort_order', $body) ? (int) $body['sort_order'] : (int) $existing['sort_order'],
            $this->statusValue($body, (int) $existing['is_published']),
            trim((string) ($body['video_url'] ?? ($existing['video_url'] ?? ''))),
            $id,
        ]);

        $row = db()->query('SELECT * FROM portfolio_items WHERE id = ' . $id)->fetch();
        json_response(['item' => $this->format($row)]);
    }

    public function destroy(): void
    {
        require_admin();
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }

        $stmt = db()->prepare('DELETE FROM portfolio_items WHERE id = ?');
        $stmt->execute([$id]);
        json_response(['message' => 'Deleted']);
    }

    /** Stored in is_published: 1 = published, 0 = unpublished, 2 = draft (only 1 is public). */
    private function statusValue(array $body, int $fallback): int
    {
        if (isset($body['status'])) {
            return ['published' => 1, 'unpublished' => 0, 'draft' => 2][(string) $body['status']] ?? $fallback;
        }
        if (array_key_exists('is_published', $body)) {
            return !empty($body['is_published']) ? 1 : 0;
        }
        return $fallback;
    }

    private function ensureGalleryColumn(): void
    {
        static $checked = false;
        if ($checked) {
            return;
        }
        $checked = true;
        try {
            if (db_driver() === 'sqlite') {
                $cols = array_column(db()->query('PRAGMA table_info(portfolio_items)')->fetchAll(), 'name');
                if (!in_array('video_url', $cols, true)) {
                    db()->exec('ALTER TABLE portfolio_items ADD COLUMN video_url VARCHAR(500) NULL');
                }
                if (!in_array('gallery', $cols, true)) {
                    db()->exec('ALTER TABLE portfolio_items ADD COLUMN gallery TEXT NULL');
                }
                return;
            }
            $video = db()->query("SHOW COLUMNS FROM portfolio_items LIKE 'video_url'")->fetch();
            if (!$video) {
                db()->exec('ALTER TABLE portfolio_items ADD COLUMN video_url VARCHAR(500) NULL');
            }
            $col = db()->query("SHOW COLUMNS FROM portfolio_items LIKE 'gallery'")->fetch();
            if (!$col) {
                db()->exec('ALTER TABLE portfolio_items ADD COLUMN gallery LONGTEXT NULL AFTER image');
            }
        } catch (Throwable $e) {
            // ignore — format() still works without column
        }
    }

    private function format(array $row): array
    {
        $tags = json_decode($row['tags'] ?: '[]', true);
        if (!is_array($tags)) {
            $tags = [];
        }

        $gallery = $this->normalizeGallery(json_decode($row['gallery'] ?? '[]', true));
        if (!$gallery && !empty($row['image'])) {
            $gallery = [$row['image']];
        }

        return [
            'id' => (int) $row['id'],
            'slug' => $row['slug'],
            'title' => $row['title'],
            'category' => $row['category'],
            'tags' => array_values($tags),
            'summary' => $row['summary'],
            'content' => $row['content'],
            'image' => $this->mediaPath($row['image']),
            'gallery' => array_map([$this, 'mediaPath'], $gallery),
            'seo_title' => $row['seo_title'],
            'seo_description' => $row['seo_description'],
            'seo_keywords' => $row['seo_keywords'],
            'is_featured' => (bool) $row['is_featured'],
            'sort_order' => (int) $row['sort_order'],
            'video_url' => (string) ($row['video_url'] ?? ''),
            'is_published' => (int) $row['is_published'] === 1,
            'status' => [0 => 'unpublished', 1 => 'published', 2 => 'draft'][(int) $row['is_published']] ?? 'unpublished',
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }

    private function mediaPath($path): string
    {
        $path = trim((string) $path);
        if ($path === '') {
            return '';
        }
        return str_replace('/assets/imgs/', '/assets/media/', $path);
    }

    private function normalizeGallery($gallery): array
    {
        if (is_string($gallery)) {
            $decoded = json_decode($gallery, true);
            if (is_array($decoded)) {
                $gallery = $decoded;
            } else {
                $gallery = array_map('trim', preg_split('/[\n,]+/', $gallery) ?: []);
            }
        }
        if (!is_array($gallery)) {
            return [];
        }
        $clean = [];
        foreach ($gallery as $url) {
            $url = $this->mediaPath($url);
            if ($url !== '') {
                $clean[] = $url;
            }
        }
        return array_values(array_unique($clean));
    }

    private function normalizeTags($tags): array
    {
        if (is_string($tags)) {
            $tags = array_map('trim', explode(',', $tags));
        }
        if (!is_array($tags)) {
            return [];
        }
        $clean = [];
        foreach ($tags as $tag) {
            $tag = trim((string) $tag);
            if ($tag !== '') {
                $clean[] = $tag;
            }
        }
        return array_values(array_unique($clean));
    }

    private function uniqueSlug(string $slug, int $ignoreId = 0): string
    {
        $base = $slug;
        $i = 1;
        while (true) {
            $stmt = db()->prepare('SELECT id FROM portfolio_items WHERE slug = ? AND id != ? LIMIT 1');
            $stmt->execute([$slug, $ignoreId]);
            if (!$stmt->fetch()) {
                return $slug;
            }
            $i++;
            $slug = $base . '-' . $i;
        }
    }

    private function seedItems(): array
    {
        $path = __DIR__ . '/../data/portfolio_seed.json';
        if (!is_file($path)) {
            return [];
        }
        $raw = json_decode((string) file_get_contents($path), true);
        if (!is_array($raw)) {
            return [];
        }
        $items = [];
        foreach ($raw as $index => $item) {
            if (!is_array($item)) {
                continue;
            }
            $slug = trim((string) ($item['slug'] ?? ''));
            $title = trim((string) ($item['title'] ?? ''));
            if ($slug === '' || $title === '') {
                continue;
            }
            $gallery = $this->normalizeGallery($item['gallery'] ?? []);
            $image = $this->mediaPath($item['image'] ?? ($gallery[0] ?? ''));
            if (!$gallery && $image) {
                $gallery = [$image];
            }
            $tags = $item['tags'] ?? [];
            if (!is_array($tags)) {
                $tags = [];
            }
            $items[] = [
                'id' => (int) ($item['id'] ?? ($index + 1)),
                'slug' => $slug,
                'title' => $title,
                'category' => trim((string) ($item['category'] ?? 'Branding')) ?: 'Branding',
                'tags' => array_values($tags),
                'summary' => (string) ($item['summary'] ?? ''),
                'content' => (string) ($item['content'] ?? ''),
                'image' => $image,
                'gallery' => $gallery,
                'seo_title' => (string) ($item['seo_title'] ?? ($title . ' | Kreativefolio')),
                'seo_description' => (string) ($item['seo_description'] ?? ($item['summary'] ?? '')),
                'seo_keywords' => (string) ($item['seo_keywords'] ?? ''),
                'is_featured' => !empty($item['is_featured']),
                'sort_order' => (int) ($item['sort_order'] ?? ($index + 1)),
                'is_published' => array_key_exists('is_published', $item) ? !empty($item['is_published']) : true,
            ];
        }
        return $items;
    }
}
