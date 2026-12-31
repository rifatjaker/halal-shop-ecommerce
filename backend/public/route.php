<?php
/* php -S router shim — mimics public_html/.htaccess exactly.
 * On Apache/cPanel this file is NOT used (.htaccess handles routing);
 * it exists only so the packaged tree can be tested with php -S.
 * You may delete it after upload. */

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Sub-folder deploy support (same as index.php): strip the folder
// prefix so /NagoyaCravings/api/... still matches the api|media rule.
$folder = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
if ($folder !== '' && strpos($path, $folder) === 0) {
    $path = substr($path, strlen($folder));
    if ($path === '') $path = '/';
}
$_SERVER['NC_ROUTED_PATH'] = $path;

// 1) Ecommerce API → its own controller; POS API + media → POS controller.
if (preg_match('#^/(api|media)(/|$)#', $path)) {
    if (preg_match('#^/api/(catalog|ecommerce)(/|$)#', $path)) {
        require __DIR__ . '/ecommerce-api.php';
        exit;
    }
    require __DIR__ . '/index.php';
    exit;
}

// 1b) private/backend folder probes → 403 (same as .htaccess [F])
if (preg_match('#^/(private|backend)(/|$)#', $path)) {
    http_response_code(403);
    exit('Forbidden');
}

// 2) Static files that exist → let the built-in server serve them
$file = __DIR__ . $path;
if ($path !== '/' && is_file($file)) {
    return false;
}

// 3) SPA fallback (root + client routes like /shop, /pos, /admin)
if (is_file(__DIR__ . '/index.html')) {
    header('Content-Type: text/html; charset=utf-8');
    readfile(__DIR__ . '/index.html');
    exit;
}
require __DIR__ . '/index.php';
