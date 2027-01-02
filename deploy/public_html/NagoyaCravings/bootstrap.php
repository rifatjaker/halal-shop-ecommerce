<?php
declare(strict_types=1);

$BASE = null;
$candidates = array_filter([
    getenv('NC_BACKEND_BASE') ?: null,
    __DIR__ . '/../private/NagoyaCravings/backend',
    __DIR__ . '/../../private/NagoyaCravings/backend',
    __DIR__ . '/..',
]);
foreach ($candidates as $base) {
    if (is_file($base . '/lib/Db.php')) {
        $BASE = $base;
        break;
    }
}
if ($BASE === null) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'server', 'message' => 'backend lib not found — check private folder placement']);
    exit;
}

define('NC_BASE', $BASE);
define('TAX_RATE_CALC', 0.1);
define('LOW_STOCK_AT', 10);

require $BASE . '/lib/http.php';
require $BASE . '/lib/Env.php';
require $BASE . '/lib/Db.php';
require $BASE . '/lib/Jwt.php';
require $BASE . '/lib/OrderEmail.php';

$cfg = require NC_BASE . '/config/config.php';
send_cors_headers($cfg['cors']);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = rtrim(
    $_SERVER['NC_ROUTED_PATH'] ?? parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/',
    '/'
);

$scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
if (in_array(basename($scriptName), ['index.php', 'ecommerce-api.php'], true)) {
    $folder = rtrim(dirname($scriptName), '/');
    if ($folder !== '' && strpos($path, $folder) === 0) {
        $path = substr($path, strlen($folder));
        if ($path === '') {
            $path = '/';
        }
    }
}
