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
    $file = __DIR__ . $path;
    if (is_file($file)) {
        $mime = mime_content_type($file) ?: 'application/octet-stream';
        header('Content-Type: ' . $mime);
        readfile($file);
        exit;
    }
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
    json_error($e->getMessage() ?: 'Server error', 500);
}
