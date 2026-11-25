<?php

require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/case_json.php';

class CaseStudyController
{
    public function index(): void
    {
        if (case_database() === null) {
            case_json_index();
        }
        ensure_case_studies(db());
        $publishedOnly = !is_admin_request() || isset($_GET['public']);

        $sections = db()->query('SELECT * FROM case_sections ORDER BY sort_order ASC, id ASC')->fetchAll();
        $sql = 'SELECT * FROM case_studies';
        if ($publishedOnly) {
            $sql .= ' WHERE is_published = 1';
        }
        $sql .= ' ORDER BY sort_order ASC, id DESC';
        $items = array_map([$this, 'format'], db()->query($sql)->fetchAll());

        json_response([
            'sections' => array_map([$this, 'formatSection'], $sections),
            'items' => $items,
        ]);
    }

    public function show(): void
    {
        if (case_database() === null) {
            case_json_show();
        }
        ensure_case_studies(db());
        $id = (int) ($_GET['id'] ?? 0);
        $slug = trim((string) ($_GET['slug'] ?? ''));
        if ($id <= 0 && $slug === '') {
            json_error('Missing id or slug');
        }

        if ($id > 0) {
            $stmt = db()->prepare('SELECT * FROM case_studies WHERE id = ? LIMIT 1');
            $stmt->execute([$id]);
        } else {
            $stmt = db()->prepare('SELECT * FROM case_studies WHERE slug = ? LIMIT 1');
            $stmt->execute([$slug]);
        }
        $row = $stmt->fetch();
        if (!$row) {
            json_error('Case study not found', 404);
        }
        if ((int) $row['is_published'] !== 1 && (!is_admin_request() || isset($_GET['public']))) {
            json_error('Case study not found', 404);
        }
        json_response(['item' => $this->format($row)]);
    }

    public function store(): void
    {
        if (case_database() === null) {
            case_json_store();
        }
        require_admin();
        ensure_case_studies(db());
        $body = json_body();
        $title = trim((string) ($body['title'] ?? ''));
        if ($title === '') {
            json_error('Title is required');
        }
        $category = trim((string) ($body['category'] ?? ''));
        if ($category === '') {
            json_error('Category is required');
        }

        $slug = trim((string) ($body['slug'] ?? ''));
        $slug = slugify($slug !== '' ? $slug : $title);
        $slug = $this->uniqueSlug($slug);
        $this->ensureSection($category);

        $stmt = db()->prepare(
            'INSERT INTO case_studies
            (slug, title, headline, category, summary, result, stats, facts, content, image, seo_title, seo_description, seo_keywords, custom_html, use_custom_html, sort_order, is_published)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $slug,
            $title,
            trim((string) ($body['headline'] ?? '')),
            $category,
            trim((string) ($body['summary'] ?? '')),
            trim((string) ($body['result'] ?? '')),
            json_encode($this->pairs($body['stats'] ?? [], 'value', 'label')),
            json_encode($this->pairs($body['facts'] ?? [], 'label', 'value')),
            (string) ($body['content'] ?? ''),
            trim((string) ($body['image'] ?? '')),
            trim((string) ($body['seo_title'] ?? '')),
            trim((string) ($body['seo_description'] ?? '')),
            trim((string) ($body['seo_keywords'] ?? '')),
            (string) ($body['custom_html'] ?? ''),
            !empty($body['use_custom_html']) ? 1 : 0,
            (int) ($body['sort_order'] ?? 0),
            $this->statusValue($body, 1),
        ]);

        $id = (int) db()->lastInsertId();
        $row = db()->query('SELECT * FROM case_studies WHERE id = ' . $id)->fetch();
        json_response(['item' => $this->format($row)], 201);
    }

    public function update(): void
    {
        if (case_database() === null) {
            case_json_update();
        }
        require_admin();
        ensure_case_studies(db());
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }
        $stmt = db()->prepare('SELECT * FROM case_studies WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_error('Case study not found', 404);
        }

        $body = json_body();
        $title = trim((string) ($body['title'] ?? $existing['title']));
        $category = trim((string) ($body['category'] ?? $existing['category']));
        if ($title === '' || $category === '') {
            json_error('Title and category are required');
        }
        $slug = slugify(trim((string) ($body['slug'] ?? $existing['slug'])));
        $slug = $this->uniqueSlug($slug, $id);
        $this->ensureSection($category);

        $stats = array_key_exists('stats', $body)
            ? $this->pairs($body['stats'], 'value', 'label')
            : $this->pairs(json_decode($existing['stats'] ?: '[]', true), 'value', 'label');
        $facts = array_key_exists('facts', $body)
            ? $this->pairs($body['facts'], 'label', 'value')
            : $this->pairs(json_decode($existing['facts'] ?: '[]', true), 'label', 'value');

        $upd = db()->prepare(
            'UPDATE case_studies SET
              slug = ?, title = ?, headline = ?, category = ?, summary = ?, result = ?, stats = ?, facts = ?,
              content = ?, image = ?, seo_title = ?, seo_description = ?, seo_keywords = ?, custom_html = ?, use_custom_html = ?, sort_order = ?, is_published = ?,
              updated_at = CURRENT_TIMESTAMP
             WHERE id = ?'
        );
        $upd->execute([
            $slug,
            $title,
            trim((string) ($body['headline'] ?? $existing['headline'])),
            $category,
            trim((string) ($body['summary'] ?? $existing['summary'])),
            trim((string) ($body['result'] ?? $existing['result'])),
            json_encode($stats),
            json_encode($facts),
            (string) ($body['content'] ?? $existing['content']),
            trim((string) ($body['image'] ?? $existing['image'])),
            trim((string) ($body['seo_title'] ?? $existing['seo_title'])),
            trim((string) ($body['seo_description'] ?? $existing['seo_description'])),
            trim((string) ($body['seo_keywords'] ?? $existing['seo_keywords'])),
            (string) ($body['custom_html'] ?? $existing['custom_html'] ?? ''),
            array_key_exists('use_custom_html', $body) ? (!empty($body['use_custom_html']) ? 1 : 0) : (int) ($existing['use_custom_html'] ?? 0),
            array_key_exists('sort_order', $body) ? (int) $body['sort_order'] : (int) $existing['sort_order'],
            $this->statusValue($body, (int) $existing['is_published']),
            $id,
        ]);

        $row = db()->query('SELECT * FROM case_studies WHERE id = ' . $id)->fetch();
        json_response(['item' => $this->format($row)]);
    }

    public function destroy(): void
    {
        if (case_database() === null) {
            case_json_destroy();
        }
        require_admin();
        ensure_case_studies(db());
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }
        $stmt = db()->prepare('DELETE FROM case_studies WHERE id = ?');
        $stmt->execute([$id]);
        json_response(['message' => 'Deleted']);
    }

    public function storeSection(): void
    {
        if (case_database() === null) {
            case_json_store_section();
        }
        require_admin();
        ensure_case_studies(db());
        $body = json_body();
        $category = trim((string) ($body['category'] ?? ''));
        $title = trim((string) ($body['title'] ?? ''));
        if ($category === '' || $title === '') {
            json_error('Section name and heading are required');
        }
        $exists = db()->prepare('SELECT id FROM case_sections WHERE category = ? LIMIT 1');
        $exists->execute([$category]);
        if ($exists->fetch()) {
            json_error('A section with that name already exists');
        }
        $sort = (int) ($body['sort_order'] ?? 0);
        if ($sort <= 0) {
            $sort = (int) db()->query('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM case_sections')->fetchColumn();
        }
        db()->prepare('INSERT INTO case_sections (category, title, intro, sort_order) VALUES (?, ?, ?, ?)')
            ->execute([$category, $title, trim((string) ($body['intro'] ?? '')), $sort]);
        $id = (int) db()->lastInsertId();
        $row = db()->query('SELECT * FROM case_sections WHERE id = ' . $id)->fetch();
        json_response(['section' => $this->formatSection($row)], 201);
    }

    public function updateSection(): void
    {
        if (case_database() === null) {
            case_json_update_section();
        }
        require_admin();
        ensure_case_studies(db());
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }
        $stmt = db()->prepare('SELECT * FROM case_sections WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            json_error('Section not found', 404);
        }
        $body = json_body();
        $category = trim((string) ($body['category'] ?? $existing['category']));
        $title = trim((string) ($body['title'] ?? $existing['title']));
        if ($category === '' || $title === '') {
            json_error('Section name and heading are required');
        }
        $taken = db()->prepare('SELECT id FROM case_sections WHERE category = ? AND id != ? LIMIT 1');
        $taken->execute([$category, $id]);
        if ($taken->fetch()) {
            json_error('A section with that name already exists');
        }
        if ($category !== $existing['category']) {
            db()->prepare('UPDATE case_studies SET category = ? WHERE category = ?')
                ->execute([$category, $existing['category']]);
        }
        db()->prepare('UPDATE case_sections SET category = ?, title = ?, intro = ?, sort_order = ? WHERE id = ?')
            ->execute([
                $category,
                $title,
                trim((string) ($body['intro'] ?? $existing['intro'])),
                array_key_exists('sort_order', $body) ? (int) $body['sort_order'] : (int) $existing['sort_order'],
                $id,
            ]);
        $row = db()->query('SELECT * FROM case_sections WHERE id = ' . $id)->fetch();
        json_response(['section' => $this->formatSection($row)]);
    }

    public function destroySection(): void
    {
        if (case_database() === null) {
            case_json_destroy_section();
        }
        require_admin();
        ensure_case_studies(db());
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) {
            json_error('Missing id');
        }
        $stmt = db()->prepare('SELECT category FROM case_sections WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $category = $stmt->fetchColumn();
        if (!$category) {
            json_error('Section not found', 404);
        }
        $used = db()->prepare('SELECT COUNT(*) FROM case_studies WHERE category = ?');
        $used->execute([$category]);
        if ((int) $used->fetchColumn() > 0) {
            json_error('Move or delete the case studies in this section first');
        }
        db()->prepare('DELETE FROM case_sections WHERE id = ?')->execute([$id]);
        json_response(['message' => 'Deleted']);
    }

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

    private function ensureSection(string $category): void
    {
        $stmt = db()->prepare('SELECT id FROM case_sections WHERE category = ? LIMIT 1');
        $stmt->execute([$category]);
        if ($stmt->fetch()) {
            return;
        }
        $sort = (int) db()->query('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM case_sections')->fetchColumn();
        db()->prepare('INSERT INTO case_sections (category, title, intro, sort_order) VALUES (?, ?, ?, ?)')
            ->execute([$category, $category, '', $sort]);
    }

    private function pairs($rows, string $a, string $b): array
    {
        if (!is_array($rows)) {
            return [];
        }
        $clean = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $left = trim((string) ($row[$a] ?? ''));
            $right = trim((string) ($row[$b] ?? ''));
            if ($left === '' && $right === '') {
                continue;
            }
            $clean[] = [$a => $left, $b => $right];
        }
        return $clean;
    }

    private function formatSection(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'category' => $row['category'],
            'title' => $row['title'],
            'intro' => (string) ($row['intro'] ?? ''),
            'sort_order' => (int) $row['sort_order'],
        ];
    }

    private function format(array $row): array
    {
        $stats = json_decode($row['stats'] ?: '[]', true);
        $facts = json_decode($row['facts'] ?: '[]', true);
        return [
            'id' => (int) $row['id'],
            'slug' => $row['slug'],
            'title' => $row['title'],
            'headline' => (string) ($row['headline'] ?? ''),
            'category' => $row['category'],
            'summary' => (string) ($row['summary'] ?? ''),
            'result' => (string) ($row['result'] ?? ''),
            'stats' => is_array($stats) ? array_values($stats) : [],
            'facts' => is_array($facts) ? array_values($facts) : [],
            'content' => (string) ($row['content'] ?? ''),
            'image' => trim((string) ($row['image'] ?? '')),
            'seo_title' => (string) ($row['seo_title'] ?? ''),
            'seo_description' => (string) ($row['seo_description'] ?? ''),
            'seo_keywords' => (string) ($row['seo_keywords'] ?? ''),
            'custom_html' => (string) ($row['custom_html'] ?? ''),
            'use_custom_html' => (int) ($row['use_custom_html'] ?? 0) === 1,
            'sort_order' => (int) $row['sort_order'],
            'is_published' => (int) $row['is_published'] === 1,
            'status' => [0 => 'unpublished', 1 => 'published', 2 => 'draft'][(int) $row['is_published']] ?? 'unpublished',
            'created_at' => $row['created_at'] ?? null,
            'updated_at' => $row['updated_at'] ?? null,
        ];
    }

    private function uniqueSlug(string $slug, int $ignoreId = 0): string
    {
        $base = $slug !== '' ? $slug : 'case-study';
        $slug = $base;
        $i = 1;
        while (true) {
            $stmt = db()->prepare('SELECT id FROM case_studies WHERE slug = ? AND id != ? LIMIT 1');
            $stmt->execute([$slug, $ignoreId]);
            if (!$stmt->fetch()) {
                return $slug;
            }
            $i++;
            $slug = $base . '-' . $i;
        }
    }
}
