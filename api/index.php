<?php
/**
 * API entry point
 * Local:  http://localhost/vue-app/api/health
 * cPanel: https://yourdomain.com/api/health
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers/cors.php';
require_once __DIR__ . '/helpers/response.php';
require_once __DIR__ . '/helpers/db.php';

cors();

$method = $_SERVER['REQUEST_METHOD'];
$uri = $_SERVER['REQUEST_URI'] ?? '/';
$path = parse_url($uri, PHP_URL_PATH) ?: '/';

// Support both /api/health and /api/index.php/health
$path = preg_replace('#^.*?/api(?:/index\.php)?#', '', $path);
$path = '/' . trim((string) $path, '/');
if ($path === '//') {
    $path = '/';
}

// Serve uploaded files directly when rewrite misses
if (str_starts_with($path, '/uploads/')) {
    // Resolve symlinks and ".." first, then make sure the file really lives inside api/uploads.
    $root = realpath(__DIR__ . '/uploads');
    $file = realpath(__DIR__ . rawurldecode($path));
    $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'mp4', 'webm', 'mov'];
    if (
        $root !== false && $file !== false
        && str_starts_with($file, $root . DIRECTORY_SEPARATOR)
        && is_file($file)
        && in_array(strtolower(pathinfo($file, PATHINFO_EXTENSION)), $allowed, true)
    ) {
        $mime = mime_content_type($file) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        readfile($file);
        exit;
    }
    json_error('Not found', 404);
}

$routes = require __DIR__ . '/routes/api.php';
$key = $method . ' ' . $path;

if (!isset($routes[$key])) {
    json_error('Route not found', 404);
}

[$controllerName, $action] = $routes[$key];
$controllerFile = __DIR__ . '/controllers/' . $controllerName . '.php';

if (!file_exists($controllerFile)) {
    json_error('Controller missing', 500);
}

require_once $controllerFile;

try {
    $controller = new $controllerName();
    $controller->$action();
} catch (Throwable $e) {
    error_log('API error: ' . $e->getMessage());
    // Details only on the local dev server; never leak internals in production.
    json_error(getenv('KF_LOCAL') ? ($e->getMessage() ?: 'Server error') : 'Server error', 500);
}
