<?php
/**
 * Local PHP server router: php -S localhost:8080 router.php
 * Apache/cPanel already uses .htaccess instead.
 */
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$file = __DIR__ . $path;

// Same protections as .htaccess: never serve hidden files or internal API folders.
if (preg_match('#(^|/)\.(?!well-known(/|$))#', $path) || preg_match('#^/api/(config|sql|helpers|controllers|models|services|routes|data)(/|$)#', $path)) {
    http_response_code(403);
    exit('Forbidden');
}

if ($path !== '/' && is_file($file)) {
    return false;
}

if (str_starts_with($path, '/api')) {
    require __DIR__ . '/api/index.php';
    return true;
}

require __DIR__ . '/index.html';
