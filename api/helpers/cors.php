<?php

function cors(): void
{
    // The site and API share one origin, so only that origin gets CORS headers.
    // Extra trusted origins can be listed in the CORS_ORIGINS env var (comma separated).
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $host = parse_url($origin, PHP_URL_HOST) . (parse_url($origin, PHP_URL_PORT) ? ':' . parse_url($origin, PHP_URL_PORT) : '');
        $extra = array_filter(array_map('trim', explode(',', (string) getenv('CORS_ORIGINS'))));
        if (strcasecmp($host, (string) ($_SERVER['HTTP_HOST'] ?? '')) === 0 || in_array($origin, $extra, true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, Authorization');
        }
    }
    header('X-Content-Type-Options: nosniff');

    if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}
