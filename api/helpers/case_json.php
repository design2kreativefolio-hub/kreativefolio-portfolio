<?php

/**
 * File store used when PDO SQLite is unavailable locally.
 * Production MySQL keeps using the SQL controller.
 */

function case_database(): ?PDO
{
    try {
        $pdo = db();
        ensure_case_studies($pdo);
        return $pdo;
    } catch (Throwable $e) {
        // The JSON file store is a local-dev fallback only; in production surface the real problem.
        if (getenv('KF_LOCAL') === '1') {
            return null;
        }
        throw $e;
    }
}

function case_json_path(): string
{
    return __DIR__ . '/../data/case_studies.json';
}

function case_json_load(): array
{
    $path = case_json_path();
    if (!is_file($path)) {
        case_json_seed();
    }
    $data = json_decode((string) file_get_contents($path), true);
    if (!is_array($data)) {
        return ['sections' => [], 'items' => []];
    }
    $data['sections'] = array_values($data['sections'] ?? []);
    $data['items'] = array_values($data['items'] ?? []);
    return $data;
}

function case_json_save(array $data): void
{
    $path = case_json_path();
    file_put_contents($path, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

function case_json_seed(): void
{
    $seedFile = __DIR__ . '/../data/case_studies_seed.php';
    $seed = is_file($seedFile) ? require $seedFile : ['sections' => [], 'items' => []];
    $sections = [];
    foreach ($seed['sections'] ?? [] as $i => $section) {
        $sections[] = [
            'id' => $i + 1,
            'category' => $section['category'],
            'title' => $section['title'],
            'intro' => $section['intro'] ?? '',
            'sort_order' => (int) ($section['sort_order'] ?? ($i + 1)),
        ];
    }
    $items = [];
    foreach ($seed['items'] ?? [] as $i => $item) {
        $items[] = [
            'id' => $i + 1,
            'slug' => $item['slug'],
            'title' => $item['title'],
            'headline' => $item['headline'] ?? '',
            'category' => $item['category'],
            'summary' => $item['summary'] ?? '',
            'result' => $item['result'] ?? '',
            'stats' => array_values($item['stats'] ?? []),
            'facts' => array_values($item['facts'] ?? []),
            'content' => $item['content'] ?? '',
            'image' => $item['image'] ?? '',
            'seo_title' => $item['seo_title'] ?? ($item['title'] . ' Case Study | Kreativefolio'),
            'seo_description' => $item['seo_description'] ?? ($item['summary'] ?? ''),
            'seo_keywords' => $item['seo_keywords'] ?? '',
            'sort_order' => (int) ($item['sort_order'] ?? ($i + 1)),
            'is_published' => true,
            'status' => 'published',
            'created_at' => date('c'),
            'updated_at' => date('c'),
        ];
    }
    case_json_save(['sections' => $sections, 'items' => $items]);
}

function case_json_status(array $body, string $fallback): string
{
    if (isset($body['status'])) {
        $status = (string) $body['status'];
        return in_array($status, ['published', 'unpublished', 'draft'], true) ? $status : $fallback;
    }
    if (array_key_exists('is_published', $body)) {
        return !empty($body['is_published']) ? 'published' : 'unpublished';
    }
    return $fallback;
}

function case_json_apply_status(array $item, string $status): array
{
    $item['status'] = $status;
    $item['is_published'] = $status === 'published';
    return $item;
}

function case_json_pairs($rows, string $a, string $b): array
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

function case_json_slug(string $slug, array $items, int $ignoreId = 0): string
{
    $base = $slug !== '' ? $slug : 'case-study';
    $slug = $base;
    $i = 1;
    $taken = [];
    foreach ($items as $item) {
        if ((int) $item['id'] !== $ignoreId) {
            $taken[$item['slug']] = true;
        }
    }
    while (isset($taken[$slug])) {
        $i++;
        $slug = $base . '-' . $i;
    }
    return $slug;
}

function case_json_index(): void
{
    $data = case_json_load();
    $publishedOnly = !is_admin_request() || isset($_GET['public']);
    $items = $data['items'];
    if ($publishedOnly) {
        $items = array_values(array_filter($items, fn($item) => !empty($item['is_published'])));
    }
    usort($data['sections'], fn($a, $b) => ($a['sort_order'] <=> $b['sort_order']) ?: ($a['id'] <=> $b['id']));
    usort($items, fn($a, $b) => ($a['sort_order'] <=> $b['sort_order']) ?: ($b['id'] <=> $a['id']));
    json_response(['sections' => $data['sections'], 'items' => $items]);
}

function case_json_show(): void
{
    $data = case_json_load();
    $id = (int) ($_GET['id'] ?? 0);
    $slug = trim((string) ($_GET['slug'] ?? ''));
    foreach ($data['items'] as $item) {
        $match = ($id > 0 && (int) $item['id'] === $id) || ($slug !== '' && $item['slug'] === $slug);
        if (!$match) {
            continue;
        }
        if (empty($item['is_published']) && (!is_admin_request() || isset($_GET['public']))) {
            json_error('Case study not found', 404);
        }
        json_response(['item' => $item]);
    }
    json_error('Case study not found', 404);
}

function case_json_store(): void
{
    require_admin();
    $body = json_body();
    $title = trim((string) ($body['title'] ?? ''));
    $category = trim((string) ($body['category'] ?? ''));
    if ($title === '' || $category === '') {
        json_error('Title and category are required');
    }
    $data = case_json_load();
    case_json_ensure_section($data, $category);
    $id = 1 + max(array_merge([0], array_map(fn($item) => (int) $item['id'], $data['items'])));
    $slug = case_json_slug(slugify(trim((string) ($body['slug'] ?? '')) ?: slugify($title)), $data['items']);
    $status = case_json_status($body, 'published');
    $item = case_json_apply_status([
        'id' => $id,
        'slug' => $slug,
        'title' => $title,
        'headline' => trim((string) ($body['headline'] ?? '')),
        'category' => $category,
        'summary' => trim((string) ($body['summary'] ?? '')),
        'result' => trim((string) ($body['result'] ?? '')),
        'stats' => case_json_pairs($body['stats'] ?? [], 'value', 'label'),
        'facts' => case_json_pairs($body['facts'] ?? [], 'label', 'value'),
        'content' => (string) ($body['content'] ?? ''),
        'image' => trim((string) ($body['image'] ?? '')),
        'seo_title' => trim((string) ($body['seo_title'] ?? '')),
        'seo_description' => trim((string) ($body['seo_description'] ?? '')),
        'seo_keywords' => trim((string) ($body['seo_keywords'] ?? '')),
        'custom_html' => (string) ($body['custom_html'] ?? ''),
        'use_custom_html' => !empty($body['use_custom_html']),
        'sort_order' => (int) ($body['sort_order'] ?? 0),
        'created_at' => date('c'),
        'updated_at' => date('c'),
    ], $status);
    $data['items'][] = $item;
    case_json_save($data);
    json_response(['item' => $item], 201);
}

function case_json_update(): void
{
    require_admin();
    $id = (int) ($_GET['id'] ?? 0);
    $data = case_json_load();
    foreach ($data['items'] as $index => $existing) {
        if ((int) $existing['id'] !== $id) {
            continue;
        }
        $body = json_body();
        $title = trim((string) ($body['title'] ?? $existing['title']));
        $category = trim((string) ($body['category'] ?? $existing['category']));
        if ($title === '' || $category === '') {
            json_error('Title and category are required');
        }
        case_json_ensure_section($data, $category);
        $slug = case_json_slug(slugify(trim((string) ($body['slug'] ?? $existing['slug']))), $data['items'], $id);
        $status = case_json_status($body, $existing['status'] ?? 'published');
        $item = case_json_apply_status([
            'id' => $id,
            'slug' => $slug,
            'title' => $title,
            'headline' => trim((string) ($body['headline'] ?? $existing['headline'])),
            'category' => $category,
            'summary' => trim((string) ($body['summary'] ?? $existing['summary'])),
            'result' => trim((string) ($body['result'] ?? $existing['result'])),
            'stats' => array_key_exists('stats', $body) ? case_json_pairs($body['stats'], 'value', 'label') : ($existing['stats'] ?? []),
            'facts' => array_key_exists('facts', $body) ? case_json_pairs($body['facts'], 'label', 'value') : ($existing['facts'] ?? []),
            'content' => (string) ($body['content'] ?? $existing['content']),
            'image' => trim((string) ($body['image'] ?? $existing['image'])),
            'seo_title' => trim((string) ($body['seo_title'] ?? $existing['seo_title'])),
            'seo_description' => trim((string) ($body['seo_description'] ?? $existing['seo_description'])),
            'seo_keywords' => trim((string) ($body['seo_keywords'] ?? $existing['seo_keywords'])),
            'custom_html' => (string) ($body['custom_html'] ?? $existing['custom_html'] ?? ''),
            'use_custom_html' => array_key_exists('use_custom_html', $body) ? !empty($body['use_custom_html']) : !empty($existing['use_custom_html']),
            'sort_order' => array_key_exists('sort_order', $body) ? (int) $body['sort_order'] : (int) $existing['sort_order'],
            'created_at' => $existing['created_at'] ?? date('c'),
            'updated_at' => date('c'),
        ], $status);
        $data['items'][$index] = $item;
        case_json_save($data);
        json_response(['item' => $item]);
    }
    json_error('Case study not found', 404);
}

function case_json_destroy(): void
{
    require_admin();
    $id = (int) ($_GET['id'] ?? 0);
    $data = case_json_load();
    $before = count($data['items']);
    $data['items'] = array_values(array_filter($data['items'], fn($item) => (int) $item['id'] !== $id));
    if (count($data['items']) === $before) {
        json_error('Case study not found', 404);
    }
    case_json_save($data);
    json_response(['message' => 'Deleted']);
}

function case_json_ensure_section(array &$data, string $category): void
{
    foreach ($data['sections'] as $section) {
        if ($section['category'] === $category) {
            return;
        }
    }
    $sort = 1 + max(array_merge([0], array_map(fn($section) => (int) $section['sort_order'], $data['sections'])));
    $id = 1 + max(array_merge([0], array_map(fn($section) => (int) $section['id'], $data['sections'])));
    $data['sections'][] = [
        'id' => $id,
        'category' => $category,
        'title' => $category,
        'intro' => '',
        'sort_order' => $sort,
    ];
}

function case_json_store_section(): void
{
    require_admin();
    $body = json_body();
    $category = trim((string) ($body['category'] ?? ''));
    $title = trim((string) ($body['title'] ?? ''));
    if ($category === '' || $title === '') {
        json_error('Section name and heading are required');
    }
    $data = case_json_load();
    foreach ($data['sections'] as $section) {
        if ($section['category'] === $category) {
            json_error('A section with that name already exists');
        }
    }
    $sort = (int) ($body['sort_order'] ?? 0);
    if ($sort <= 0) {
        $sort = 1 + max(array_merge([0], array_map(fn($section) => (int) $section['sort_order'], $data['sections'])));
    }
    $id = 1 + max(array_merge([0], array_map(fn($section) => (int) $section['id'], $data['sections'])));
    $section = [
        'id' => $id,
        'category' => $category,
        'title' => $title,
        'intro' => trim((string) ($body['intro'] ?? '')),
        'sort_order' => $sort,
    ];
    $data['sections'][] = $section;
    case_json_save($data);
    json_response(['section' => $section], 201);
}

function case_json_update_section(): void
{
    require_admin();
    $id = (int) ($_GET['id'] ?? 0);
    $data = case_json_load();
    foreach ($data['sections'] as $index => $existing) {
        if ((int) $existing['id'] !== $id) {
            continue;
        }
        $body = json_body();
        $category = trim((string) ($body['category'] ?? $existing['category']));
        $title = trim((string) ($body['title'] ?? $existing['title']));
        if ($category === '' || $title === '') {
            json_error('Section name and heading are required');
        }
        foreach ($data['sections'] as $section) {
            if ($section['category'] === $category && (int) $section['id'] !== $id) {
                json_error('A section with that name already exists');
            }
        }
        if ($category !== $existing['category']) {
            foreach ($data['items'] as $itemIndex => $item) {
                if ($item['category'] === $existing['category']) {
                    $data['items'][$itemIndex]['category'] = $category;
                }
            }
        }
        $section = [
            'id' => $id,
            'category' => $category,
            'title' => $title,
            'intro' => trim((string) ($body['intro'] ?? $existing['intro'])),
            'sort_order' => array_key_exists('sort_order', $body) ? (int) $body['sort_order'] : (int) $existing['sort_order'],
        ];
        $data['sections'][$index] = $section;
        case_json_save($data);
        json_response(['section' => $section]);
    }
    json_error('Section not found', 404);
}

function case_json_destroy_section(): void
{
    require_admin();
    $id = (int) ($_GET['id'] ?? 0);
    $data = case_json_load();
    $category = null;
    foreach ($data['sections'] as $section) {
        if ((int) $section['id'] === $id) {
            $category = $section['category'];
        }
    }
    if ($category === null) {
        json_error('Section not found', 404);
    }
    foreach ($data['items'] as $item) {
        if ($item['category'] === $category) {
            json_error('Move or delete the case studies in this section first');
        }
    }
    $data['sections'] = array_values(array_filter($data['sections'], fn($section) => (int) $section['id'] !== $id));
    case_json_save($data);
    json_response(['message' => 'Deleted']);
}
