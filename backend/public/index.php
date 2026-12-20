<?php
declare(strict_types=1);
/**
 * Nagoya Cravings API — front controller.
 *
 * Works in BOTH layouts (auto-detects the lib/config base):
 *   DEV  backend/public/index.php        → lib at backend/lib
 *   LIVE public_html/index.php           → lib at ../private/NagoyaCravings/backend/lib
 *
 * Routes:
 *   POST /api/pos/auth/login            { staffId, password } → { token, staff }
 *   GET  /api/pos/auth/me               (Bearer) → { staff }
 *   GET  /api/pos/dashboard             (manager Bearer) → stats + low stock
 *   GET  /api/pos/stock-report          (manager Bearer) → stock report (summary + items)
 *   GET  /api/pos/admin/products        (manager Bearer) → full catalog
 *   POST /api/pos/admin/products        (manager Bearer) → create product
 *   POST /api/pos/admin/products/{id}   (manager Bearer) → update product
 *   POST /api/pos/admin/media/upload    (admin or manager Bearer)
 *   POST /api/admin/media/upload?type=… (admin Bearer)
 *   POST /api/pos/sales                { items:[{id,qty}], paymentMethod, deposit? }
 *   GET  /api/pos/returns/search        (manager Bearer) ?receipt=R-…  → sale + returnable items
 *   POST /api/pos/returns               (manager Bearer) → process a return (restores stock)
 *   GET  /api/pos/returns               (manager Bearer) → recent returns
 *   GET  /media/{type}/{file}
 *
 * Dev server:  php -S 127.0.0.1:8010 -t backend/public backend/public/route.php
 */

// ---- locate backend code base (lib/config) ----
// PRIVATE folder pointer (outside public_html). The first existing one wins:
//   cPanel standard :  /home/a2techno/domains/a2technologiesbd.com
//                       ├── private/NagoyaCravings/backend/lib
//                       └── public_html/index.php   → __DIR__ . '/../private/...'
//   alternate depth :  if index.php ever sits one level deeper, or private
//                       lives at the domains level → __DIR__ . '/../../private/...'
//   dev             :  backend/public/index.php        → backend/lib
// You can also force it with an environment variable: NC_BACKEND_BASE
$BASE = null;
$candidates = array_filter([
    getenv('NC_BACKEND_BASE') ?: null,                            // manual override
    __DIR__ . '/../private/NagoyaCravings/backend',               // LIVE (cPanel standard)
    __DIR__ . '/../../private/NagoyaCravings/backend',            // LIVE (alternate depth)
    __DIR__ . '/..',                                              // DEV:  backend/public → backend
]);
foreach ($candidates as $base) {
    if (is_file($base . '/lib/Db.php')) { $BASE = $base; break; }
}
if ($BASE === null) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'server', 'message' => 'backend lib not found — check private folder placement']);
    exit;
}
define('NC_BASE', $BASE);

define('TAX_RATE_CALC', 0.1); // consumption tax (matches POS UI)
define('LOW_STOCK_AT', 10);  // dashboard low-stock alert threshold (0 = sold out)

require $BASE . '/lib/http.php';
require $BASE . '/lib/Env.php';
require $BASE . '/lib/Db.php';
require $BASE . '/lib/Jwt.php';

$cfg = require NC_BASE . '/config/config.php';
send_cors_headers($cfg['cors']);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path   = rtrim(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/', '/');

/* Sub-folder deploy support: when the app lives at e.g.
 * /NagoyaCravings/ (index.php + .htaccess inside that folder), the
 * request path carries the folder prefix (/NagoyaCravings/api/...).
 * Strip the folder prefix so routes keep matching /api/... and
 * /media/... no matter where the app is mounted.
 * Only applied when SCRIPT_NAME really points at index.php (Apache
 * rewrite); the php -S built-in server puts the request path in
 * SCRIPT_NAME, where stripping would corrupt routes. */
$scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
if (substr($scriptName, -10) === '/index.php') {
    $folder = rtrim(dirname($scriptName), '/');
    if ($folder !== '' && strpos($path, $folder) === 0) {
        $path = substr($path, strlen($folder));
        if ($path === '') $path = '/';
    }
}

/* ---------------- logger (private logs dir, outside public_html) ---------------- */
function app_log(string $channel, array $data): void
{
    global $cfg;
    $dir = $cfg['storage']['logs_dir'];
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    @file_put_contents(
        $dir . '/' . $channel . '-' . date('Y-m-d') . '.log',
        date('c') . ' ' . json_encode($data, JSON_UNESCAPED_UNICODE) . PHP_EOL,
        FILE_APPEND
    );
}

/* ================================================================
 * MEDIA — images live in the PRIVATE folder (outside public_html)
 * and are streamed through whitelisted endpoints.
 *   GET /media/{products|categories}/<file>  → image (public, cached)
 * ================================================================ */
if ($method === 'GET' && preg_match('#^/media/([a-z]+)/(.+)$#i', $path, $m)) {
    $type = strtolower($m[1]);
    $name = basename($m[2]); // strips any traversal attempt
    $typeCfg = $cfg['storage']['types'][$type] ?? null;
    if ($typeCfg === null || !preg_match('/^[a-zA-Z0-9._-]{1,120}$/', $name)) {
        json_out(400, ['error' => 'bad_request']);
    }
    $file = Env::path($typeCfg['dir']) . '/' . $name;
    if (!is_file($file)) json_out(404, ['error' => 'not_found']);

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file) ?: 'application/octet-stream';
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . (string)filesize($file));
    header('Cache-Control: public, max-age=31536000, immutable');
    readfile($file);
    exit;
}

/* POST /api/pos/auth/login — POS staff login (audience "pos") */
if ($method === 'POST' && $path === '/api/pos/auth/login') {
    $b = json_body();
    $staffId  = trim((string)($b['staffId'] ?? ''));
    $password = (string)($b['password'] ?? '');

    if ($staffId === '' || $password === '') {
        json_out(422, ['error' => 'validation', 'message' => 'Staff ID and password are required']);
    }
    if (strlen($password) > 128) {
        json_out(422, ['error' => 'validation', 'message' => 'Password too long']);
    }

    $stmt = Db::pdo()->prepare(
        'SELECT id, staff_code, full_name, role, password_hash, is_active
           FROM pos_staff
          WHERE staff_code = ?
          LIMIT 1'
    );
    $stmt->execute([$staffId]);
    $staff = $stmt->fetch();

    // constant-ish response: same message for unknown user & bad password
    $okPassword = $staff && password_verify($password, $staff['password_hash']);
    if (!$staff || !$okPassword || !$staff['is_active']) {
        usleep(150000); // slow brute force slightly
        json_out(401, ['error' => 'auth', 'message' => 'Wrong Staff ID or password (authentication failed)']);
    }

    $token = Jwt::issue([
        'sub'  => (int)$staff['id'],
        'code' => $staff['staff_code'],
        'name' => $staff['full_name'],
        'role' => $staff['role'],
    ], $cfg['audiences']['pos']);

    // audit log (jti enables revocation checks later)
    $JwtPayload = Jwt::payloadOf($token);
    Db::pdo()->prepare('INSERT INTO pos_login_audit (staff_id, jti, ip) VALUES (?, ?, ?)')
        ->execute([$staff['id'], $JwtPayload['jti'], $_SERVER['REMOTE_ADDR'] ?? '']);

    // touch last activity (lightweight session bookkeeping)
    Db::pdo()->prepare('UPDATE pos_staff SET password_hash = password_hash WHERE id = ?')
        ->execute([$staff['id']]);

    json_out(200, [
        'token' => $token,
        'staff' => [
            'id'    => (int)$staff['id'],
            'code'  => $staff['staff_code'],
            'name'  => $staff['full_name'],
            'role'  => $staff['role'],
        ],
        'expiresIn' => $cfg['jwt']['ttl'],
    ]);
}

/* GET /api/pos/auth/me — verify a POS token */
if ($method === 'GET' && $path === '/api/pos/auth/me') {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        $claims = Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }
    json_out(200, ['staff' => [
        'id'    => $claims['sub'],
        'code'  => $claims['code'],
        'name'  => $claims['name'],
        'role'  => $claims['role'],
        'exp'   => $claims['exp'],
    ]]);
}

/* ================= POS catalog (LIVE database — no mock fallback) =================
 * GET /api/pos/categories  (Bearer pos)
 * GET /api/pos/products    (Bearer pos)  ?q=&cat=&barcode=
 * ================================================================================ */
if ($method === 'GET' && ($path === '/api/pos/categories' || $path === '/api/pos/products')) {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }

    if ($path === '/api/pos/categories') {
        $rows = Db::pdo()->query(
            'SELECT id, slug, name FROM product_categories ORDER BY id'
        )->fetchAll();
        json_out(200, ['categories' => $rows, 'count' => count($rows)]);
    }

    $q       = trim((string)($_GET['q'] ?? ''));
    $cat     = trim((string)($_GET['cat'] ?? ''));
    $barcode = trim((string)($_GET['barcode'] ?? ''));

    $sql = 'SELECT p.id, p.slug, p.name, p.name_jp, p.price, p.old_price, p.image, p.barcode,
                   p.stock, p.rating, p.is_new, p.is_popular, p.is_ramadan,
                   c.slug AS category, c.name AS category_name
              FROM products p
         LEFT JOIN product_categories c ON c.id = p.category_id
             WHERE p.is_active = 1';
    $args = [];
    if ($barcode !== '') {
        $sql .= ' AND p.barcode = ?';
        $args[] = $barcode;
    }
    if ($cat !== '') {
        $sql .= ' AND c.slug = ?';
        $args[] = $cat;
    }
    if ($q !== '') {
        $sql .= ' AND (p.name LIKE ? OR p.name_jp LIKE ? OR p.slug LIKE ? OR p.barcode = ?)';
        $like = '%' . $q . '%';
        array_push($args, $like, $like, $like, $q);
    }
    $sql .= ' ORDER BY p.is_popular DESC, p.id LIMIT 500';

    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    $rows = $st->fetchAll();

    // image field already stored as /media/products/<file> — pass through
    json_out(200, ['products' => $rows, 'count' => count($rows)]);
}

/* ================================================================
 * MANAGER DASHBOARD + PRODUCT MANAGEMENT (POS JWT, role manager/admin)
 *   GET  /api/pos/dashboard              → stats + low-stock alert list
 *   GET  /api/pos/admin/products         → full catalog incl. inactive
 *   POST /api/pos/admin/products         → create product
 *   POST /api/pos/admin/products/{id}    → update product (partial)
 * Cashiers (role="cashier") are rejected with 403.
 * ================================================================ */

/* verify a POS JWT whose role is manager or admin; returns claims */
function require_manager(array $cfg): array
{
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        $claims = Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }
    if (!in_array($claims['role'] ?? '', ['manager', 'admin'], true)) {
        json_out(403, ['error' => 'forbidden', 'message' => 'Manager role required']);
    }
    return $claims;
}

if ($method === 'GET' && $path === '/api/pos/dashboard') {
    require_manager($cfg);
    $pdo = Db::pdo();
    $s = $pdo->query(
        'SELECT COUNT(*) AS total,
                COALESCE(SUM(stock <= 0), 0)                    AS out_of_stock,
                COALESCE(SUM(stock > 0 AND stock <= ' . LOW_STOCK_AT . '), 0) AS low_stock
           FROM products WHERE is_active = 1'
    )->fetch();
    $t = $pdo->query(
        'SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total
           FROM sales WHERE DATE(created_at) = CURDATE()'
    )->fetch();
    $low = $pdo->query(
        'SELECT p.id, p.name, p.image, p.stock, p.barcode, c.name AS category_name
           FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
          WHERE p.is_active = 1 AND p.stock <= ' . LOW_STOCK_AT . '
          ORDER BY p.stock ASC, p.id ASC
          LIMIT 30'
    )->fetchAll();

    // Monitoring report range. The dashboard default is the last 7 days.
    // Supplying start/end (inclusive) filters both payment breakdown and trend.
    $rangeStart = $_GET['start'] ?? null;
    $rangeEnd = $_GET['end'] ?? null;
    $validDate = static function ($value) {
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) return false;
        [$y, $m, $d] = array_map('intval', explode('-', $value));
        return checkdate($m, $d, $y);
    };
    if (($rangeStart === null) !== ($rangeEnd === null)) {
        json_out(400, ['error' => 'invalid_range', 'message' => 'start and end are both required']);
    }
    if ($rangeStart !== null && (!$validDate($rangeStart) || !$validDate($rangeEnd) || $rangeStart > $rangeEnd)) {
        json_out(400, ['error' => 'invalid_range', 'message' => 'Invalid inclusive date range']);
    }

    if ($rangeStart !== null) {
        $payStmt = $pdo->prepare(
            'SELECT payment_method, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE DATE(created_at) >= ? AND DATE(created_at) <= ?
           GROUP BY payment_method'
        );
        $payStmt->execute([$rangeStart, $rangeEnd]);
        $pay = $payStmt->fetchAll();
        $trendStmt = $pdo->prepare(
            'SELECT DATE(created_at) AS d, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE DATE(created_at) >= ? AND DATE(created_at) <= ?
           GROUP BY DATE(created_at) ORDER BY d'
        );
        $trendStmt->execute([$rangeStart, $rangeEnd]);
        $week = $trendStmt->fetchAll();
    } else {
        $pay = $pdo->query(
            'SELECT payment_method, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE DATE(created_at) >= CURDATE() - INTERVAL 6 DAY
           GROUP BY payment_method'
        )->fetchAll();
        $week = $pdo->query(
            'SELECT DATE(created_at) AS d, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE created_at >= CURDATE() - INTERVAL 6 DAY
           GROUP BY DATE(created_at) ORDER BY d'
        )->fetchAll();
    }

    json_out(200, [
        'stats' => [
            'totalProducts' => (int)$s['total'],
            'lowStock'      => (int)$s['low_stock'],
            'outOfStock'    => (int)$s['out_of_stock'],
            'todaySales'    => (int)$t['n'],
            'todayTotal'    => (int)$t['total'],
        ],
        'todayByPayment' => $pay,
        'week'           => $week,
        'lowStockAt' => LOW_STOCK_AT,
        'lowStock'   => $low,
    ]);
}

/* ================================================================
 * STOCK REPORT (manager only)
 *   GET /api/pos/stock-report
 *     → summary numbers + per-category breakdown + every product
 *       line with its stock value and status (out / low / ok).
 *   Used by the "Stock report" modal on the manager dashboard.
 * ================================================================ */
if ($method === 'GET' && $path === '/api/pos/stock-report') {
    require_manager($cfg);

    $rows = Db::pdo()->query(
        'SELECT p.id, p.slug, p.name, p.name_jp, p.barcode, p.price, p.stock,
                p.is_active, p.updated_at,
                c.name AS category_name, c.slug AS category
           FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
          ORDER BY c.name IS NULL, c.name, p.name'
    )->fetchAll();

    $items   = [];
    $summary = [
        'totalItems'   => 0,   // every product row
        'activeItems'  => 0,   // visible on EC + POS
        'hiddenItems'  => 0,   // is_active = 0 (kept, but not sold)
        'totalUnits'   => 0,   // sum of stock
        'totalValue'   => 0,   // sum of stock x retail price (JPY)
        'outOfStock'   => 0,
        'lowStock'     => 0,
        'ok'           => 0,
        'categories'   => 0,
    ];
    $catMap = [];

    foreach ($rows as $r) {
        $stock  = (int)$r['stock'];
        $price  = (int)$r['price'];
        $value  = $stock * $price;
        $active = ((int)$r['is_active']) === 1;

        if ($stock <= 0)                    $status = 'out';
        elseif ($stock <= LOW_STOCK_AT)     $status = 'low';
        else                                $status = 'ok';

        $items[] = [
            'id'            => (int)$r['id'],
            'slug'          => $r['slug'],
            'name'          => $r['name'],
            'name_jp'       => $r['name_jp'],
            'barcode'       => $r['barcode'],
            'category'      => $r['category'],
            'category_name' => $r['category_name'],
            'price'         => $price,
            'stock'         => $stock,
            'stock_value'   => $value,
            'status'        => $status,
            'is_active'     => $active,
            'updated_at'    => $r['updated_at'],
        ];

        $summary['totalItems']++;
        if ($active) $summary['activeItems']++; else $summary['hiddenItems']++;
        $summary['totalUnits'] += $stock;
        $summary['totalValue'] += $value;
        if ($status === 'out')      $summary['outOfStock']++;
        elseif ($status === 'low')  $summary['lowStock']++;
        else                        $summary['ok']++;

        $key = $r['category_name'] ?: '— no category —';
        if (!isset($catMap[$key])) {
            $catMap[$key] = [
                'category'    => $key,
                'products'    => 0,
                'units'       => 0,
                'value'       => 0,
                'outOfStock'  => 0,
                'lowStock'    => 0,
            ];
        }
        $catMap[$key]['products']++;
        $catMap[$key]['units']    += $stock;
        $catMap[$key]['value']    += $value;
        if ($status === 'out')     $catMap[$key]['outOfStock']++;
        elseif ($status === 'low') $catMap[$key]['lowStock']++;
    }

    $summary['categories'] = count($catMap);
    ksort($catMap);

    json_out(200, [
        'generatedAt' => date('Y-m-d H:i:s'),
        'lowStockAt'  => LOW_STOCK_AT,
        'summary'     => $summary,
        'byCategory'  => array_values($catMap),
        'items'       => $items,
    ]);
}

if ($method === 'GET' && $path === '/api/pos/admin/products') {
    require_manager($cfg);
    $q   = trim((string)($_GET['q'] ?? ''));
    $cat = trim((string)($_GET['cat'] ?? ''));

    $sql = 'SELECT p.id, p.slug, p.name, p.name_jp, p.category_id, p.sub_category, p.brand,
                   p.weight, p.price, p.old_price, p.image, p.barcode, p.stock, p.rating,
                   p.is_new, p.is_popular, p.is_ramadan, p.is_active,
                   c.slug AS category, c.name AS category_name
              FROM products p
         LEFT JOIN product_categories c ON c.id = p.category_id
             WHERE 1';
    $args = [];
    if ($cat !== '') { $sql .= ' AND c.slug = ?'; $args[] = $cat; }
    if ($q !== '') {
        $sql .= ' AND (p.name LIKE ? OR p.name_jp LIKE ? OR p.slug LIKE ? OR p.barcode = ?)';
        $like = '%' . $q . '%';
        array_push($args, $like, $like, $like, $q);
    }
    $sql .= ' ORDER BY p.id DESC LIMIT 1000';
    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    $rows = $st->fetchAll();
    json_out(200, ['products' => $rows, 'count' => count($rows)]);
}

/* validate + normalise one product payload; returns [errors, fields] */
function product_payload(array $b, bool $creating): array
{
    $errors = [];
    $f = [];

    $name = trim((string)($b['name'] ?? ''));
    if ($creating && $name === '') $errors[] = 'Product name is required';
    if ($name !== '') {
        if (mb_strlen($name) > 160) $errors[] = 'Name too long (max 160)';
        $f['name'] = $name;
    }
    if (array_key_exists('name_jp', $b)) {
        $f['name_jp'] = $b['name_jp'] === null ? null : mb_substr(trim((string)$b['name_jp']), 0, 160);
    }
    foreach (['brand', 'weight'] as $k) {
        if (array_key_exists($k, $b)) $f[$k] = $b[$k] === null ? null : mb_substr(trim((string)$b[$k]), 0, 80);
    }

    // category (null = none)
    if (array_key_exists('category_id', $b)) {
        $cid = (int)($b['category_id'] ?: 0);
        if ($cid > 0) {
            $c = Db::pdo()->prepare('SELECT id FROM product_categories WHERE id = ?');
            $c->execute([$cid]);
            if (!$c->fetch()) $errors[] = "Category #{$cid} not found";
            else $f['category_id'] = $cid;
        } else {
            $f['category_id'] = null;
        }
    }

    // money / stock
    if (isset($b['price'])) {
        $price = (int)$b['price'];
        if ($price < 0) $errors[] = 'Price cannot be negative';
        else $f['price'] = $price;
    }
    if (array_key_exists('old_price', $b)) {
        $op = $b['old_price'] === null || $b['old_price'] === '' ? null : (int)$b['old_price'];
        if ($op !== null && $op < 0) $errors[] = 'Old price cannot be negative';
        else $f['old_price'] = $op;
    }
    if (isset($b['stock'])) {
        $stock = (int)$b['stock'];
        if ($stock < 0) $errors[] = 'Stock cannot be negative';
        else $f['stock'] = $stock;
    }

    // barcode ('' → NULL); JAN/EAN style, unique across products
    if (array_key_exists('barcode', $b)) {
        $bc = trim((string)($b['barcode'] ?? ''));
        if ($bc === '') {
            $f['barcode'] = null;
        } elseif (!preg_match('/^[\x20-\x7E]{1,48}$/', $bc)) {
            // Code 128 Code Set B = full printable ASCII, up to 48 chars
            $errors[] = 'Barcode must be 1–48 printable characters (Code 128 compatible)';
        } else {
            $f['barcode'] = $bc;
        }
    }

    // image ('' → NULL) — pass the /media/... URL returned by the upload API
    if (array_key_exists('image', $b)) {
        $img = trim((string)($b['image'] ?? ''));
        if ($img !== '' && !preg_match('#^/media/[a-z]+/[a-zA-Z0-9._-]{1,120}$#', $img) && !preg_match('#^https?://#', $img)) {
            $errors[] = 'Image must be a /media/... URL from the upload API';
        } else {
            $f['image'] = $img === '' ? null : mb_substr($img, 0, 255);
        }
    }

    foreach (['is_new', 'is_popular', 'is_ramadan', 'is_active'] as $k) {
        if (array_key_exists($k, $b)) $f[$k] = !empty($b[$k]) ? 1 : 0;
    }

    return [$errors, $f];
}

if ($method === 'POST' && $path === '/api/pos/admin/products') {
    require_manager($cfg);
    [$errors, $f] = product_payload(json_body(), true);
    if (!isset($f['price'])) $errors[] = 'Price is required';
    if (!isset($f['stock'])) $f['stock'] = 0; // default
    if ($errors) json_out(422, ['error' => 'validation', 'message' => implode(' / ', $errors)]);

    // unique barcode check (DB also enforces it)
    if (!empty($f['barcode'])) {
        $st = Db::pdo()->prepare('SELECT id FROM products WHERE barcode = ?');
        $st->execute([$f['barcode']]);
        if ($st->fetch()) json_out(409, ['error' => 'conflict', 'message' => 'Barcode already used by another product']);
    }

    // slug from the name (fallback random), kept unique
    $base = strtolower(trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower($f['name'])), '-'));
    if ($base === '') $base = 'product';
    $base = substr($base, 0, 140);
    $slug = $base;
    for ($i = 0; $i < 5; $i++) {
        $st = Db::pdo()->prepare('SELECT id FROM products WHERE slug = ?');
        $st->execute([$slug]);
        if (!$st->fetch()) break;
        $slug = $base . '-' . substr(bin2hex(random_bytes(2)), 0, 4);
    }
    $f['slug'] = $slug;

    $cols = array_keys($f);
    $ph   = implode(', ', array_fill(0, count($cols), '?'));
    $sql  = 'INSERT INTO products (' . implode(', ', $cols) . ') VALUES (' . $ph . ')';
    $st   = Db::pdo()->prepare($sql);
    $st->execute(array_values($f));
    $id = (int)Db::pdo()->lastInsertId();

    app_log('uploads', ['action' => 'product_create', 'id' => $id, 'name' => $f['name'], 'by' => 'manager']);
    $row = Db::pdo()->query('SELECT * FROM products WHERE id = ' . $id)->fetch();
    json_out(201, ['product' => $row]);
}

if (($method === 'POST' || $method === 'PUT' || $method === 'PATCH')
    && preg_match('#^/api/pos/admin/products/(\d+)$#', $path, $m)) {
    require_manager($cfg);
    $id = (int)$m[1];
    $st = Db::pdo()->prepare('SELECT id FROM products WHERE id = ?');
    $st->execute([$id]);
    if (!$st->fetch()) json_out(404, ['error' => 'not_found', 'message' => "Product #{$id} not found"]);

    [$errors, $f] = product_payload(json_body(), false);
    if ($errors) json_out(422, ['error' => 'validation', 'message' => implode(' / ', $errors)]);
    if (!$f) json_out(422, ['error' => 'validation', 'message' => 'No updatable fields in request']);

    // unique barcode check (excluding this product)
    if (!empty($f['barcode'])) {
        $st = Db::pdo()->prepare('SELECT id FROM products WHERE barcode = ? AND id != ?');
        $st->execute([$f['barcode'], $id]);
        if ($st->fetch()) json_out(409, ['error' => 'conflict', 'message' => 'Barcode already used by another product']);
    }

    $set = implode(', ', array_map(fn($c) => "$c = ?", array_keys($f)));
    $st  = Db::pdo()->prepare("UPDATE products SET $set WHERE id = ?");
    $st->execute([...array_values($f), $id]);

    app_log('uploads', ['action' => 'product_update', 'id' => $id, 'fields' => array_keys($f), 'by' => 'manager']);
    $row = Db::pdo()->query('SELECT * FROM products WHERE id = ' . $id)->fetch();
    json_out(200, ['product' => $row]);
}

/* ================= POS sale (checkout) =================
 * POST /api/pos/sales  { items: [{id, qty}], paymentMethod, deposit? }
 * → transactional stock decrement + sale record (shared with EC stock)
 * 409 if any item is out of stock / insufficient — no partial writes.
 * ==================================================================== */
if ($method === 'POST' && $path === '/api/pos/sales') {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        $claims = Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }

    $b     = json_body();
    $items = $b['items'] ?? [];
    if (!is_array($items) || !count($items)) {
        json_out(422, ['error' => 'validation', 'message' => 'items[] is required']);
    }
    $payment = in_array($b['paymentMethod'] ?? '', ['cash', 'card', 'emoney', 'qr'], true)
        ? $b['paymentMethod'] : 'cash';
    $deposit = max(0, (int)($b['deposit'] ?? 0));

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $lineItems = [];
        $total = 0;
        $sel = $pdo->prepare(
            'SELECT id, name, price, stock FROM products WHERE id = ? AND is_active = 1 FOR UPDATE'
        );
        $dec = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

        foreach ($items as $it) {
            $id  = (int)($it['id'] ?? 0);
            $qty = (int)($it['qty'] ?? 0);
            if ($id <= 0 || $qty <= 0) {
                throw new DomainException('Invalid item (id/qty)');
            }
            $sel->execute([$id]);
            $p = $sel->fetch();
            if (!$p)            throw new DomainException("Product #{$id} not found");
            if ((int)$p['stock'] < $qty) {
                throw new DomainException("Insufficient stock for {$p['name']} (have {$p['stock']}, need {$qty})");
            }
            $dec->execute([$qty, $id]);
            $lineItems[] = ['id' => $id, 'qty' => $qty, 'unit_price' => (int)$p['price'], 'name' => $p['name']];
            $total += (int)$p['price'] * $qty;
        }

        $taxIncl = (int)round($total - $total / (1 + TAX_RATE_CALC));
        $receiptNo = 'R-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));

        $pdo->prepare('INSERT INTO sales (staff_id, payment_method, total, tax_incl, deposit, change_given, receipt_no)
                       VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([
                (int)$claims['sub'], $payment, $total, $taxIncl,
                $payment === 'cash' ? $deposit : $total,
                $payment === 'cash' ? max(0, $deposit - $total) : 0,
                $receiptNo,
            ]);
        $saleId = (int)$pdo->lastInsertId();

        $ins = $pdo->prepare('INSERT INTO sale_items (sale_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)');
        foreach ($lineItems as $li) {
            $ins->execute([$saleId, $li['id'], $li['qty'], $li['unit_price']]);
        }

        $pdo->commit();

        // return fresh stock for the touched products so the register UI syncs
        $st = $pdo->prepare('SELECT id, stock FROM products WHERE id = ?');
        $stocks = [];
        foreach ($lineItems as $li) {
            $st->execute([$li['id']]);
            $r = $st->fetch();
            $stocks[$li['id']] = (int)$r['stock'];
        }
        app_log('sales', ['sale' => $saleId, 'receipt' => $receiptNo, 'total' => $total, 'staff' => $claims['code'] ?? '']);

        json_out(201, [
            'saleId'    => $saleId,
            'receiptNo' => $receiptNo,
            'total'     => $total,
            'taxIncl'   => $taxIncl,
            'stocks'    => $stocks,
        ]);
    } catch (DomainException $e) {
        $pdo->rollBack();
        json_out(409, ['error' => 'stock', 'message' => $e->getMessage()]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(500, ['error' => 'server', 'message' => 'Sale failed: ' . $e->getMessage()]);
    }
}

/* ================================================================
 * PRODUCT RETURNS (customer brings goods back → manager refunds)
 *
 *   GET  /api/pos/returns/search?receipt=R-…  (manager)
 *        → the original sale + every line with how many units are
 *          still returnable (sold − already returned)
 *   POST /api/pos/returns { saleId, items:[{saleItemId,qty}],
 *                           reason?, refundMethod? }   (manager)
 *        → transactional: writes pos_returns + pos_return_items and
 *          puts the returned units BACK into products.stock
 *   GET  /api/pos/returns?limit=…               (manager)
 *        → recent returns (audit list)
 *
 * Cashiers are rejected with 403 — only a manager may refund.
 * ================================================================ */

/* GET /api/pos/sales/recent — recent sales (manager).
 * Used by the returns screen when the customer has no receipt:
 * the manager picks the sale by date/time instead of typing a code. */
if ($method === 'GET' && $path === '/api/pos/sales/history') {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }

    $period = strtolower(trim((string)($_GET['period'] ?? 'today')));
    $from = trim((string)($_GET['from'] ?? ''));
    $to = trim((string)($_GET['to'] ?? ''));
    $q = trim((string)($_GET['q'] ?? ''));
    $limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
    $page = max(1, (int)($_GET['page'] ?? 1));
    $offset = ($page - 1) * $limit;

    $where = [];
    $args = [];
    if ($period === 'today') {
        $where[] = 'DATE(s.created_at) = CURDATE()';
    } elseif ($period === 'yesterday') {
        $where[] = 'DATE(s.created_at) = CURDATE() - INTERVAL 1 DAY';
    } elseif ($period === 'custom') {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) {
            json_out(422, ['error' => 'validation', 'message' => 'Valid from and to dates are required']);
        }
        $where[] = 'DATE(s.created_at) BETWEEN ? AND ?';
        $args[] = $from;
        $args[] = $to;
    }
    if ($q !== '') {
        $where[] = '(s.receipt_no LIKE ? OR st.staff_code LIKE ? OR st.full_name LIKE ?)';
        $like = '%' . $q . '%';
        array_push($args, $like, $like, $like);
    }

    $countSql = 'SELECT COUNT(*) AS total FROM sales s LEFT JOIN pos_staff st ON st.id = s.staff_id';
    if ($where) $countSql .= ' WHERE ' . implode(' AND ', $where);
    $countSt = Db::pdo()->prepare($countSql);
    $countSt->execute($args);
    $total = (int)$countSt->fetch()['total'];

    $sql = 'SELECT s.id, s.receipt_no, s.total, s.tax_incl, s.deposit, s.change_given,
                   s.payment_method, s.created_at, st.staff_code AS staff_code,
                   (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS line_count
              FROM sales s
         LEFT JOIN pos_staff st ON st.id = s.staff_id';
    if ($where) $sql .= ' WHERE ' . implode(' AND ', $where);
    $sql .= ' ORDER BY s.created_at DESC, s.id DESC LIMIT ' . $limit . ' OFFSET ' . $offset;
    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    json_out(200, [
        'sales' => $st->fetchAll(),
        'pagination' => [
            'page' => $page,
            'pageSize' => $limit,
            'total' => $total,
            'totalPages' => (int)ceil($total / $limit),
        ],
    ]);
}

if ($method === 'GET' && preg_match('#^/api/pos/sales/history/(\d+)$#', $path, $m)) {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    try {
        Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }

    $saleId = (int)$m[1];
    $st = Db::pdo()->prepare(
        'SELECT s.id, s.receipt_no, s.payment_method, s.total, s.tax_incl, s.deposit,
                s.change_given, s.created_at, st.staff_code AS staff_code
           FROM sales s
      LEFT JOIN pos_staff st ON st.id = s.staff_id
          WHERE s.id = ?
          LIMIT 1'
    );
    $st->execute([$saleId]);
    $sale = $st->fetch();
    if (!$sale) json_out(404, ['error' => 'not_found', 'message' => 'Sale not found']);

    $st = Db::pdo()->prepare(
        'SELECT si.id, si.qty, si.unit_price, p.name, p.name_jp
           FROM sale_items si
      LEFT JOIN products p ON p.id = si.product_id
          WHERE si.sale_id = ?
       ORDER BY si.id'
    );
    $st->execute([$saleId]);
    json_out(200, ['sale' => $sale, 'items' => $st->fetchAll()]);
}

if ($method === 'GET' && $path === '/api/pos/sales/recent') {
    require_manager($cfg);
    $limit = min(50, max(1, (int)($_GET['limit'] ?? 15)));
    $st = Db::pdo()->prepare(
        'SELECT s.id, s.receipt_no, s.total, s.payment_method, s.created_at,
                st.staff_code AS staff_code,
                (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS line_count
           FROM sales s
      LEFT JOIN pos_staff st ON st.id = s.staff_id
          ORDER BY s.id DESC
          LIMIT ' . $limit
    );
    $st->execute();
    json_out(200, ['sales' => $st->fetchAll()]);
}

/* GET /api/pos/returns/search — find the original sale by receipt no. */
if ($method === 'GET' && $path === '/api/pos/returns/search') {
    require_manager($cfg);
    $receipt = trim((string)($_GET['receipt'] ?? ''));
    if ($receipt === '') {
        json_out(422, ['error' => 'validation', 'message' => 'Receipt number is required']);
    }

    $st = Db::pdo()->prepare(
        'SELECT s.id, s.receipt_no, s.payment_method, s.total, s.tax_incl,
                s.deposit, s.change_given, s.created_at,
                st.staff_code AS staff_code, st.full_name AS staff_name
           FROM sales s
      LEFT JOIN pos_staff st ON st.id = s.staff_id
          WHERE s.receipt_no = ?
          LIMIT 1'
    );
    $st->execute([$receipt]);
    $sale = $st->fetch();
    if (!$sale) {
        json_out(404, ['error' => 'not_found', 'message' => "No sale found for receipt “{$receipt}”"]);
    }

    // every line of the sale + how many units are still returnable
    $st = Db::pdo()->prepare(
        'SELECT si.id AS sale_item_id, si.product_id, si.qty, si.unit_price,
                p.name, p.name_jp, p.barcode, p.image,
                COALESCE((SELECT SUM(ri.qty)
                            FROM pos_return_items ri
                           WHERE ri.sale_item_id = si.id), 0) AS returned_qty
           FROM sale_items si
      LEFT JOIN products p ON p.id = si.product_id
          WHERE si.sale_id = ?
       ORDER BY si.id'
    );
    $st->execute([$sale['id']]);
    $items = $st->fetchAll();
    foreach ($items as &$it) {
        $it['returned_qty']   = (int)$it['returned_qty'];
        $it['returnable_qty'] = max(0, (int)$it['qty'] - (int)$it['returned_qty']);
    }
    unset($it);

    json_out(200, ['sale' => $sale, 'items' => $items]);
}

/* POST /api/pos/returns — process a return and restore the stock. */
if ($method === 'POST' && $path === '/api/pos/returns') {
    $claims = require_manager($cfg);

    $b     = json_body();
    $saleId = (int)($b['saleId'] ?? 0);
    $items = $b['items'] ?? [];
    if ($saleId <= 0) {
        json_out(422, ['error' => 'validation', 'message' => 'saleId is required']);
    }
    if (!is_array($items) || !count($items)) {
        json_out(422, ['error' => 'validation', 'message' => 'Select at least one item to return']);
    }
    $reason = trim((string)($b['reason'] ?? ''));
    if (mb_strlen($reason) > 255) $reason = mb_substr($reason, 0, 255);
    $refund = in_array($b['refundMethod'] ?? '', ['cash', 'card', 'emoney', 'qr', 'store_credit'], true)
        ? $b['refundMethod'] : 'cash';

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        // lock the original sale so a return can't race with a sale edit
        $sel = $pdo->prepare('SELECT id, receipt_no FROM sales WHERE id = ? FOR UPDATE');
        $sel->execute([$saleId]);
        $sale = $sel->fetch();
        if (!$sale) throw new DomainException("Sale #{$saleId} not found");

        // lock the sale line → two managers can never return the same unit twice
        $lockItem = $pdo->prepare(
            'SELECT id, product_id, qty, unit_price
               FROM sale_items
              WHERE id = ? AND sale_id = ?
              FOR UPDATE'
        );
        $sumReturned = $pdo->prepare(
            'SELECT COALESCE(SUM(qty), 0) FROM pos_return_items WHERE sale_item_id = ?'
        );
        $prodName = $pdo->prepare('SELECT name FROM products WHERE id = ?');
        $incStock = $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ?');

        $lines = [];
        $total = 0;
        $seen  = [];
        foreach ($items as $it) {
            $saleItemId = (int)($it['saleItemId'] ?? 0);
            $qty        = (int)($it['qty'] ?? 0);
            if ($saleItemId <= 0 || $qty <= 0) {
                throw new DomainException('Invalid item (saleItemId / qty)');
            }
            if (isset($seen[$saleItemId])) {
                throw new DomainException('The same item was listed twice');
            }
            $seen[$saleItemId] = true;

            $lockItem->execute([$saleItemId, $saleId]);
            $row = $lockItem->fetch();
            if (!$row) {
                throw new DomainException("Sale item #{$saleItemId} does not belong to this sale");
            }

            $prodName->execute([$row['product_id']]);
            $name = (string)($prodName->fetchColumn() ?: ('product #' . $row['product_id']));

            $sumReturned->execute([$saleItemId]);
            $already   = (int)$sumReturned->fetchColumn();
            $remaining = (int)$row['qty'] - $already;
            if ($remaining <= 0) {
                throw new DomainException("“{$name}” was already fully returned");
            }
            if ($qty > $remaining) {
                throw new DomainException("Too many units of “{$name}” — only {$remaining} left to return");
            }

            $incStock->execute([$qty, (int)$row['product_id']]);
            $lines[] = [
                'sale_item_id' => $saleItemId,
                'product_id'   => (int)$row['product_id'],
                'qty'          => $qty,
                'unit_price'   => (int)$row['unit_price'],
            ];
            $total += (int)$row['unit_price'] * $qty;
        }

        $taxRefund = (int)round($total - $total / (1 + TAX_RATE_CALC));
        $returnNo  = 'R-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));

        $pdo->prepare(
            'INSERT INTO pos_returns (sale_id, return_no, staff_id, reason, refund_method, total_refunded, tax_refunded)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $saleId, $returnNo, (int)$claims['sub'],
            $reason === '' ? null : $reason, $refund, $total, $taxRefund,
        ]);
        $returnId = (int)$pdo->lastInsertId();

        $ins = $pdo->prepare(
            'INSERT INTO pos_return_items (return_id, sale_item_id, product_id, qty, unit_price)
             VALUES (?, ?, ?, ?, ?)'
        );
        foreach ($lines as $l) {
            $ins->execute([$returnId, $l['sale_item_id'], $l['product_id'], $l['qty'], $l['unit_price']]);
        }

        $pdo->commit();

        // fresh stock for the touched products so the dashboard syncs
        $st = $pdo->prepare('SELECT id, stock FROM products WHERE id = ?');
        $stocks = [];
        foreach ($lines as $l) {
            $st->execute([$l['product_id']]);
            $r = $st->fetch();
            $stocks[$l['product_id']] = (int)$r['stock'];
        }

        app_log('returns', [
            'return'   => $returnId,
            'returnNo' => $returnNo,
            'sale'     => $saleId,
            'receipt'  => $sale['receipt_no'],
            'total'    => $total,
            'staff'    => $claims['code'] ?? '',
        ]);

        json_out(201, [
            'returnId'      => $returnId,
            'returnNo'      => $returnNo,
            'saleId'        => $saleId,
            'receiptNo'     => $sale['receipt_no'],
            'totalRefunded' => $total,
            'taxRefunded'   => $taxRefund,
            'refundMethod'  => $refund,
            'stocks'        => $stocks,
        ]);
    } catch (DomainException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(409, ['error' => 'return', 'message' => $e->getMessage()]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(500, ['error' => 'server', 'message' => 'Return failed: ' . $e->getMessage()]);
    }
}

/* GET /api/pos/returns — recent returns (audit list for the manager). */
if ($method === 'GET' && $path === '/api/pos/returns') {
    require_manager($cfg);
    $limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));

    $st = Db::pdo()->prepare(
        'SELECT r.id, r.return_no, r.sale_id, r.reason, r.refund_method,
                r.total_refunded, r.tax_refunded, r.created_at,
                s.receipt_no,
                st.staff_code AS staff_code, st.full_name AS staff_name,
                (SELECT COALESCE(SUM(qty), 0) FROM pos_return_items ri WHERE ri.return_id = r.id) AS qty_returned,
                (SELECT COUNT(*)                      FROM pos_return_items ri WHERE ri.return_id = r.id) AS line_count
           FROM pos_returns r
      LEFT JOIN sales s      ON s.id  = r.sale_id
      LEFT JOIN pos_staff st ON st.id = r.staff_id
          ORDER BY r.id DESC
          LIMIT ' . $limit
    );
    $st->execute();
    $rows = $st->fetchAll();

    json_out(200, ['returns' => $rows, 'count' => count($rows)]);
}

/* ================================================================
 * UPLOAD — images for any whitelisted type (admin only, aud="admin")
 *   POST /api/admin/media/upload?type=products|categories   multipart: file
 *   (legacy alias: POST /api/admin/products/upload  → type=products)
 *   → saved in {PRIVATE_ROOT}/uploads/<type>/, returns public media URL
 * ================================================================ */
if ($method === 'POST' && ($path === '/api/admin/media/upload'
    || $path === '/api/admin/products/upload'
    || $path === '/api/pos/admin/media/upload')) {
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    // accepted: an admin JWT (aud="admin") OR a POS JWT (aud="pos")
    // whose role is manager/admin — this is how the manager dashboard
    // uploads product photos from the register session.
    $claims = null;
    try {
        $claims = Jwt::verify($token, $cfg['audiences']['admin']);
    } catch (RuntimeException $e) {
        try {
            $pos = Jwt::verify($token, $cfg['audiences']['pos']);
            if (in_array($pos['role'] ?? '', ['manager', 'admin'], true)) $claims = $pos;
        } catch (RuntimeException $e2) { $claims = null; }
    }
    if ($claims === null) json_out(401, ['error' => 'auth', 'message' => 'Admin or manager token required']);

    $type = strtolower((string)($_GET['type'] ?? 'products'));
    $typeCfg = $cfg['storage']['types'][$type] ?? null;
    if ($typeCfg === null) json_out(422, ['error' => 'validation', 'message' => 'Unknown media type — allowed: ' . implode(', ', array_keys($cfg['storage']['types']))]);

    if (empty($_FILES['file'])) json_out(422, ['error' => 'validation', 'message' => 'No file uploaded (field: file)']);
    $up = $_FILES['file'];
    if (($up['error'] ?? 1) !== UPLOAD_ERR_OK) json_out(422, ['error' => 'validation', 'message' => 'Upload error code ' . $up['error']]);
    if (($up['size'] ?? 0) > 5 * 1024 * 1024) json_out(422, ['error' => 'validation', 'message' => 'Max file size is 5 MB']);

    $info = @getimagesize($up['tmp_name']);
    if ($info === false) json_out(422, ['error' => 'validation', 'message' => 'Not a valid image']);
    $extMap = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    $ext = $extMap[$info['mime']] ?? null;
    if ($ext === null) json_out(422, ['error' => 'validation', 'message' => 'Only JPEG / PNG / WebP / GIF allowed']);

    $dir = Env::path($typeCfg['dir']);
    if (!is_dir($dir)) @mkdir($dir, 0755, true);

    $name = date('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . $ext;
    if (!move_uploaded_file($up['tmp_name'], $dir . '/' . $name)) {
        json_out(500, ['error' => 'server', 'message' => 'Could not move uploaded file']);
    }
    app_log('uploads', ['type' => $type, 'file' => $name, 'size' => $up['size'], 'ip' => $_SERVER['REMOTE_ADDR'] ?? '']);

    json_out(201, [
        'type' => $type,
        'file' => $name,
        'url'  => $typeCfg['url'] . '/' . $name, // e.g. /media/products/20260101-ab12cd34.jpg
    ]);
}

/* ========================= Restaurant ordering ========================= */
$restaurantPosClaims = null;
$restaurantPosToken = bearer_token();
if ($restaurantPosToken) {
    try { $restaurantPosClaims = Jwt::verify($restaurantPosToken, $cfg['audiences']['pos']); }
    catch (RuntimeException $e) { $restaurantPosClaims = null; }
}
$requireRestaurantStaff = function(bool $managerOnly = false) use (&$restaurantPosClaims): array {
    if (!$restaurantPosClaims) json_out(401, ['error' => 'auth', 'message' => 'Restaurant staff login required']);
    if ($managerOnly && !in_array($restaurantPosClaims['role'] ?? '', ['manager', 'admin'], true)) {
        json_out(403, ['error' => 'forbidden', 'message' => 'Manager permission required']);
    }
    return $restaurantPosClaims;
};

if ($method === 'GET' && $path === '/api/restaurant/menu') {
    $rows = Db::pdo()->query("SELECT id,name,name_jp,description,price,image_url,category FROM restaurant_menu_items WHERE is_available=1 ORDER BY sort_order ASC,name ASC")->fetchAll();
    foreach ($rows as &$row) $row['price'] = (float)$row['price'];
    json_out(200, ['items' => $rows]);
}

if ($method === 'GET' && $path === '/api/restaurant/dashboard') {
    $requireRestaurantStaff();
    $pdo = Db::pdo();
    $today = $pdo->query("SELECT COUNT(*) AS orders_count, COALESCE(SUM(subtotal),0) AS total FROM restaurant_orders WHERE status='checked_out' AND DATE(checked_out_at)=CURDATE()")->fetch();
    $active = $pdo->query("SELECT COUNT(*) AS orders_count FROM restaurant_orders WHERE status IN ('new','preparing','ready','served')")->fetch();
    $tables = $pdo->query("SELECT COUNT(*) AS tables_count FROM restaurant_tables WHERE is_active=1")->fetch();
    $menu = $pdo->query("SELECT COUNT(*) AS items_count FROM restaurant_menu_items WHERE is_available=1")->fetch();
    json_out(200, [
        'todayOrders' => (int)$today['orders_count'],
        'todayTotal' => (float)$today['total'],
        'activeOrders' => (int)$active['orders_count'],
        'activeTables' => (int)$tables['tables_count'],
        'availableMenuItems' => (int)$menu['items_count'],
    ]);
}

if ($method === 'GET' && preg_match('#^/api/restaurant/table/(.+)$#', $path, $tm)) {
    $token = urldecode($tm[1]);
    $stmt = Db::pdo()->prepare("SELECT id,table_number,qr_token,is_active FROM restaurant_tables WHERE qr_token=?");
    $stmt->execute([$token]);
    $table = $stmt->fetch();
    if (!$table || !(bool)$table['is_active']) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $items = Db::pdo()->query("SELECT id,name,name_jp,description,price,image_url,category FROM restaurant_menu_items WHERE is_available=1 ORDER BY sort_order ASC,name ASC")->fetchAll();
    foreach ($items as &$item) $item['price'] = (float)$item['price'];
    json_out(200, ['table' => $table, 'items' => $items]);
}

if ($method === 'POST' && $path === '/api/restaurant/orders') {
    $body = json_body();
    $tableToken = trim((string)($body['tableToken'] ?? ''));
    $items = is_array($body['items'] ?? null) ? $body['items'] : [];
    $note = trim((string)($body['note'] ?? ''));
    if ($tableToken === '') json_out(422, ['error' => 'validation', 'message' => 'Table is required']);
    if (!$items && $note === '') json_out(422, ['error' => 'validation', 'message' => 'Select a menu item or enter a kitchen note']);

    $stmt = Db::pdo()->prepare("SELECT id,table_number,is_active FROM restaurant_tables WHERE qr_token=?");
    $stmt->execute([$tableToken]);
    $table = $stmt->fetch();
    if (!$table || !(bool)$table['is_active']) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $subtotal = 0.0;
        $lines = [];
        $menuStmt = $pdo->prepare("SELECT id,name,price,is_available FROM restaurant_menu_items WHERE id=?");
        foreach ($items as $input) {
            $id = (int)($input['id'] ?? 0);
            $qty = (int)($input['qty'] ?? 0);
            if ($id <= 0 || $qty <= 0) throw new RuntimeException('Invalid cart item');
            $menuStmt->execute([$id]);
            $menu = $menuStmt->fetch();
            if (!$menu || !(bool)$menu['is_available']) throw new RuntimeException('Menu item unavailable');
            $price = (float)$menu['price'];
            $subtotal += $price * $qty;
            $lines[] = ['id' => $id, 'name' => $menu['name'], 'price' => $price, 'qty' => $qty];
        }
        $orderNo = 'R-' . date('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        $sessionStmt = $pdo->prepare("SELECT id FROM restaurant_sessions WHERE table_id=? AND status IN ('open','bill_requested') ORDER BY id DESC LIMIT 1");
        $sessionStmt->execute([(int)$table['id']]);
        $session = $sessionStmt->fetch();
        if (!$session) {
            $pdo->prepare("INSERT INTO restaurant_sessions (table_id,status) VALUES (?,'open')")->execute([(int)$table['id']]);
            $sessionId = (int)$pdo->lastInsertId();
        } else {
            $sessionId = (int)$session['id'];
        }
        $insert = $pdo->prepare("INSERT INTO restaurant_orders (table_id,session_id,order_no,customer_note,subtotal,status) VALUES (?,?,?,?,?, 'new')");
        $insert->execute([(int)$table['id'], $sessionId, $orderNo, trim((string)($body['note'] ?? '')) ?: null, $subtotal]);
        $orderId = (int)$pdo->lastInsertId();
        $itemInsert = $pdo->prepare("INSERT INTO restaurant_order_items (order_id,menu_item_id,name,unit_price,qty,line_total) VALUES (?,?,?,?,?,?)");
        foreach ($lines as $line) {
            $itemInsert->execute([$orderId, $line['id'], $line['name'], $line['price'], $line['qty'], $line['price'] * $line['qty']]);
        }
        $pdo->commit();
        json_out(201, ['orderNo' => $orderNo, 'tableNumber' => $table['table_number'], 'subtotal' => $subtotal]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(422, ['error' => 'validation', 'message' => $e->getMessage()]);
    }
}

/* Customer asks for final bill; staff can then find/checkout the table. */
if ($method === 'POST' && $path === '/api/restaurant/sessions/request-bill') {
    $body = json_body();
    $tableToken = trim((string)($body['tableToken'] ?? ''));
    if ($tableToken === '') json_out(422, ['error' => 'validation', 'message' => 'Table is required']);
    $tableStmt = Db::pdo()->prepare("SELECT id,table_number FROM restaurant_tables WHERE qr_token=? AND is_active=1");
    $tableStmt->execute([$tableToken]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare("SELECT id FROM restaurant_sessions WHERE table_id=? AND status IN ('open','bill_requested') ORDER BY id DESC LIMIT 1");
    $sessionStmt->execute([(int)$table['id']]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active table session']);
    Db::pdo()->prepare("UPDATE restaurant_sessions SET status='bill_requested',bill_requested_at=COALESCE(bill_requested_at,CURRENT_TIMESTAMP) WHERE id=?")
        ->execute([(int)$session['id']]);
    json_out(200, ['ok' => true, 'tableNumber' => $table['table_number']]);
}

if ($method === 'GET' && $path === '/api/restaurant/sessions') {
    $requireRestaurantStaff();
    $rows = Db::pdo()->query("
        SELECT s.id,s.status,s.bill_requested_at,t.id AS table_id,t.table_number,
               COALESCE(SUM(o.subtotal),0) AS subtotal,
               COUNT(o.id) AS order_count
        FROM restaurant_sessions s
        JOIN restaurant_tables t ON t.id=s.table_id
        LEFT JOIN restaurant_orders o ON o.session_id=s.id AND o.status!='cancelled'
        WHERE s.status IN ('open','bill_requested')
        GROUP BY s.id,t.id,t.table_number,s.status,s.bill_requested_at
        ORDER BY s.status='bill_requested' DESC,s.updated_at DESC
    ")->fetchAll();
    foreach ($rows as &$row) {
        $row['subtotal'] = (float)$row['subtotal'];
        $row['order_count'] = (int)$row['order_count'];
    }
    json_out(200, ['sessions' => $rows]);
}

if ($method === 'GET' && preg_match('#^/api/restaurant/bills/by-table/(.+)$#', $path, $bm)) {
    $requireRestaurantStaff();
    $tableNumber = urldecode($bm[1]);
    $tableStmt = Db::pdo()->prepare("SELECT id,table_number FROM restaurant_tables WHERE table_number=?");
    $tableStmt->execute([$tableNumber]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare("SELECT id,status,bill_requested_at FROM restaurant_sessions WHERE table_id=? AND status IN ('open','bill_requested') ORDER BY id DESC LIMIT 1");
    $sessionStmt->execute([(int)$table['id']]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active bill for this table']);

    $orderStmt = Db::pdo()->prepare("SELECT id,order_no,customer_note,subtotal,status,created_at FROM restaurant_orders WHERE session_id=? AND status!='cancelled' ORDER BY created_at");
    $orderStmt->execute([(int)$session['id']]);
    $orders = $orderStmt->fetchAll();
    $itemStmt = Db::pdo()->prepare("SELECT name,SUM(qty) AS qty,SUM(line_total) AS line_total FROM restaurant_order_items WHERE order_id IN (SELECT id FROM restaurant_orders WHERE session_id=? AND status!='cancelled') GROUP BY name ORDER BY name");
    $itemStmt->execute([(int)$session['id']]);
    $items = $itemStmt->fetchAll();
    $notes = [];
    $total = 0.0;
    foreach ($orders as &$order) {
        $total += (float)$order['subtotal'];
        $order['subtotal'] = (float)$order['subtotal'];
        if (trim((string)$order['customer_note']) !== '') $notes[] = trim((string)$order['customer_note']);
    }
    foreach ($items as &$item) {
        $item['qty'] = (int)$item['qty'];
        $item['line_total'] = (float)$item['line_total'];
    }
    json_out(200, ['session' => $session, 'table' => $table, 'orders' => $orders, 'items' => $items, 'notes' => $notes, 'total' => $total]);
}

if ($method === 'POST' && preg_match('#^/api/restaurant/bills/by-table/(.+)/checkout$#', $path, $bc)) {
    $requireRestaurantStaff();
    $tableNumber = urldecode($bc[1]);
    $tableStmt = Db::pdo()->prepare("SELECT id,table_number FROM restaurant_tables WHERE table_number=?");
    $tableStmt->execute([$tableNumber]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare("SELECT id,status FROM restaurant_sessions WHERE table_id=? AND status IN ('open','bill_requested') ORDER BY id DESC LIMIT 1");
    $sessionStmt->execute([(int)$table['id']]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active bill for this table']);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $payment = trim((string)(json_body()['paymentMethod'] ?? 'cash'));
        $itemStmt = $pdo->prepare("SELECT name,SUM(qty) AS qty,SUM(line_total) AS line_total FROM restaurant_order_items WHERE order_id IN (SELECT id FROM restaurant_orders WHERE session_id=? AND status!='cancelled') GROUP BY name ORDER BY name");
        $itemStmt->execute([(int)$session['id']]);
        $items = $itemStmt->fetchAll();
        $orderStmt = $pdo->prepare("SELECT id,order_no,customer_note,subtotal,status,created_at FROM restaurant_orders WHERE session_id=? AND status!='cancelled' ORDER BY created_at");
        $orderStmt->execute([(int)$session['id']]);
        $orders = $orderStmt->fetchAll();
        $total = 0.0;
        $notes = [];
        foreach ($orders as &$order) {
            $total += (float)$order['subtotal'];
            if (trim((string)$order['customer_note']) !== '') $notes[] = trim((string)$order['customer_note']);
        }
        $pdo->prepare("UPDATE restaurant_orders SET status='checked_out',payment_method=?,checked_out_at=CURRENT_TIMESTAMP WHERE session_id=? AND status!='cancelled'")
            ->execute([$payment,(int)$session['id']]);
        $pdo->prepare("UPDATE restaurant_sessions SET status='checked_out',payment_method=?,checked_out_at=CURRENT_TIMESTAMP WHERE id=?")
            ->execute([$payment,(int)$session['id']]);
        $pdo->commit();
        foreach ($items as &$item) { $item['qty']=(int)$item['qty']; $item['line_total']=(float)$item['line_total']; }
        json_out(200, ['table' => $table, 'sessionId' => (int)$session['id'], 'orders' => $orders, 'items' => $items, 'notes' => $notes, 'total' => $total, 'paymentMethod' => $payment]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(422, ['error' => 'validation', 'message' => $e->getMessage()]);
    }
}

if ($method === 'GET' && $path === '/api/restaurant/orders') {
    $requireRestaurantStaff();
    $status = trim((string)($_GET['status'] ?? ''));
    $sql = "SELECT o.*,t.table_number FROM restaurant_orders o JOIN restaurant_tables t ON t.id=o.table_id";
    $params = [];
    if ($status !== '') { $sql .= " WHERE o.status=?"; $params[] = $status; }
    $sql .= " ORDER BY o.created_at DESC";
    $stmt = Db::pdo()->prepare($sql);
    $stmt->execute($params);
    $orders = $stmt->fetchAll();
    $itemStmt = Db::pdo()->prepare("SELECT name,qty,unit_price,line_total FROM restaurant_order_items WHERE order_id=?");
    foreach ($orders as &$order) {
        $itemStmt->execute([(int)$order['id']]);
        $order['items'] = $itemStmt->fetchAll();
        $order['subtotal'] = (float)$order['subtotal'];
    }
    json_out(200, ['orders' => $orders]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/orders/([0-9]+)/status$#', $path, $sm)) {
    $requireRestaurantStaff();
    $status = trim((string)(json_body()['status'] ?? ''));
    if (!in_array($status, ['new','preparing','ready','served','cancelled','checked_out'], true)) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid status']);
    }
    $stmt = Db::pdo()->prepare("UPDATE restaurant_orders SET status=? WHERE id=?");
    $stmt->execute([$status, (int)$sm[1]]);
    json_out(200, ['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/restaurant/orders/([0-9]+)/checkout$#', $path, $cm)) {
    $requireRestaurantStaff();
    $body = json_body();
    $payment = trim((string)($body['paymentMethod'] ?? 'cash'));
    $stmt = Db::pdo()->prepare("UPDATE restaurant_orders SET status='checked_out',payment_method=?,checked_out_at=CURRENT_TIMESTAMP WHERE id=?");
    $stmt->execute([$payment, (int)$cm[1]]);
    json_out(200, ['ok' => true]);
}

if ($method === 'GET' && $path === '/api/restaurant/tables') {
    $requireRestaurantStaff();
    $rows = Db::pdo()->query("SELECT id,table_number,qr_token,is_active FROM restaurant_tables ORDER BY CAST(table_number AS UNSIGNED),table_number")->fetchAll();
    json_out(200, ['tables' => $rows]);
}

if ($method === 'POST' && $path === '/api/restaurant/tables') {
    $requireRestaurantStaff(true);
    $body = json_body();
    $number = trim((string)($body['tableNumber'] ?? ''));
    if ($number === '') json_out(422, ['error' => 'validation', 'message' => 'Table number required']);
    $token = sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
        random_int(0,0xffff),random_int(0,0xffff),random_int(0,0xffff),
        random_int(0,0xffff),random_int(0,0xffff),random_int(0,0xffff),
        random_int(0,0xffff),random_int(0,0xffff));
    try {
        $stmt = Db::pdo()->prepare("INSERT INTO restaurant_tables (table_number,qr_token) VALUES (?,?)");
        $stmt->execute([$number,$token]);
        json_out(201, ['id' => (int)Db::pdo()->lastInsertId(), 'tableNumber' => $number, 'qrToken' => $token]);
    } catch (PDOException $e) { json_out(422, ['error' => 'validation', 'message' => 'Table number or QR token already exists']); }
}

if ($method === 'DELETE' && preg_match('#^/api/restaurant/tables/([0-9]+)$#', $path, $tm)) {
    $requireRestaurantStaff(true);
    Db::pdo()->prepare("DELETE FROM restaurant_tables WHERE id=?")->execute([(int)$tm[1]]);
    json_out(200, ['ok' => true]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/tables/([0-9]+)$#', $path, $tm)) {
    $requireRestaurantStaff(true);
    $number = trim((string)(json_body()['tableNumber'] ?? ''));
    if ($number === '') json_out(422, ['error' => 'validation', 'message' => 'Table number required']);
    try {
        $stmt = Db::pdo()->prepare("UPDATE restaurant_tables SET table_number=? WHERE id=?");
        $stmt->execute([$number, (int)$tm[1]]);
        json_out(200, ['ok' => true]);
    } catch (PDOException $e) {
        json_out(422, ['error' => 'validation', 'message' => 'Table number already exists']);
    }
}

if ($method === 'GET' && $path === '/api/restaurant/menu/manage') {
    $requireRestaurantStaff();
    $rows = Db::pdo()->query("SELECT * FROM restaurant_menu_items ORDER BY sort_order ASC,name ASC")->fetchAll();
    foreach ($rows as &$row) $row['price'] = (float)$row['price'];
    json_out(200, ['items' => $rows]);
}

if ($method === 'POST' && $path === '/api/restaurant/menu/manage') {
    $requireRestaurantStaff(true);
    $b = json_body();
    $name = trim((string)($b['name'] ?? ''));
    $price = (float)($b['price'] ?? 0);
    if ($name === '' || $price < 0) json_out(422, ['error' => 'validation', 'message' => 'Name and valid price required']);
    $stmt = Db::pdo()->prepare("INSERT INTO restaurant_menu_items (name,name_jp,description,price,image_url,category,is_available,sort_order) VALUES (?,?,?,?,?,?,?,?)");
    $stmt->execute([$name,trim((string)($b['nameJp'] ?? '')) ?: null,trim((string)($b['description'] ?? '')) ?: null,$price,trim((string)($b['imageUrl'] ?? '')) ?: null,trim((string)($b['category'] ?? '')) ?: null,(int)($b['isAvailable'] ?? 1),(int)($b['sortOrder'] ?? 0)]);
    json_out(201, ['id' => (int)Db::pdo()->lastInsertId()]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/menu/manage/([0-9]+)$#', $path, $mm)) {
    $requireRestaurantStaff(true);
    $b = json_body();
    $name = trim((string)($b['name'] ?? ''));
    $price = (float)($b['price'] ?? -1);
    if ($name === '' || $price < 0) json_out(422, ['error' => 'validation', 'message' => 'Name and valid price required']);
    $stmt = Db::pdo()->prepare("UPDATE restaurant_menu_items SET name=?,name_jp=?,description=?,price=?,image_url=?,category=?,is_available=?,sort_order=? WHERE id=?");
    $stmt->execute([
        $name,
        trim((string)($b['nameJp'] ?? '')) ?: null,
        trim((string)($b['description'] ?? '')) ?: null,
        $price,
        trim((string)($b['imageUrl'] ?? '')) ?: null,
        trim((string)($b['category'] ?? '')) ?: null,
        (int)($b['isAvailable'] ?? 1),
        (int)($b['sortOrder'] ?? 0),
        (int)$mm[1],
    ]);
    json_out(200, ['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/restaurant/menu/manage/([0-9]+)$#', $path, $mm)) {
    $requireRestaurantStaff(true);
    Db::pdo()->prepare("DELETE FROM restaurant_menu_items WHERE id=?")->execute([(int)$mm[1]]);
    json_out(200, ['ok' => true]);
}

/* ========================= POS staff user management ========================= */
$requirePosAdmin = function() use (&$restaurantPosClaims): array {
    if (!$restaurantPosClaims) json_out(401, ['error' => 'auth', 'message' => 'POS admin login required']);
    if (($restaurantPosClaims['role'] ?? '') !== 'admin') {
        json_out(403, ['error' => 'forbidden', 'message' => 'POS admin permission required']);
    }
    return $restaurantPosClaims;
};

if ($method === 'GET' && $path === '/api/pos/admin/users') {
    $requirePosAdmin();
    $rows = Db::pdo()->query("SELECT id,staff_code,full_name,role,is_active,created_at,updated_at FROM pos_staff ORDER BY role,staff_code")->fetchAll();
    json_out(200, ['users' => $rows]);
}

if ($method === 'POST' && $path === '/api/pos/admin/users') {
    $requirePosAdmin();
    $b = json_body();
    $code = strtoupper(trim((string)($b['staffCode'] ?? '')));
    $name = trim((string)($b['fullName'] ?? ''));
    $role = trim((string)($b['role'] ?? 'cashier'));
    $password = (string)($b['password'] ?? '');
    if (!preg_match('/^[A-Z0-9_-]{2,32}$/', $code)) json_out(422, ['error' => 'validation', 'message' => 'Staff ID must be 2-32 letters/numbers']);
    if ($name === '') json_out(422, ['error' => 'validation', 'message' => 'Full name is required']);
    if (!in_array($role, ['cashier','restaurant_staff','manager','admin'], true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid role']);
    if (strlen($password) < 4) json_out(422, ['error' => 'validation', 'message' => 'Password must be at least 4 characters']);
    try {
        $stmt = Db::pdo()->prepare("INSERT INTO pos_staff (staff_code,full_name,role,password_hash,is_active) VALUES (?,?,?,?,1)");
        $stmt->execute([$code,$name,$role,password_hash($password,PASSWORD_BCRYPT)]);
        json_out(201, ['id' => (int)Db::pdo()->lastInsertId()]);
    } catch (PDOException $e) {
        json_out(422, ['error' => 'validation', 'message' => 'Staff ID already exists']);
    }
}

if ($method === 'PATCH' && preg_match('#^/api/pos/admin/users/([0-9]+)$#', $path, $um)) {
    $requirePosAdmin();
    $b = json_body();
    $allowed = ['cashier','restaurant_staff','manager','admin'];
    $role = trim((string)($b['role'] ?? ''));
    $name = trim((string)($b['fullName'] ?? ''));
    $password = (string)($b['password'] ?? '');
    $isActive = array_key_exists('isActive', $b) ? (int)(bool)$b['isActive'] : null;
    if ($role !== '' && !in_array($role, $allowed, true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid role']);
    if ($name !== '' && strlen($name) > 80) json_out(422, ['error' => 'validation', 'message' => 'Name is too long']);
    if ($password !== '' && strlen($password) < 4) json_out(422, ['error' => 'validation', 'message' => 'Password must be at least 4 characters']);

    $fields = [];
    $params = [];
    if ($name !== '') { $fields[] = 'full_name=?'; $params[] = $name; }
    if ($role !== '') { $fields[] = 'role=?'; $params[] = $role; }
    if ($isActive !== null) { $fields[] = 'is_active=?'; $params[] = $isActive; }
    if ($password !== '') { $fields[] = 'password_hash=?'; $params[] = password_hash($password,PASSWORD_BCRYPT); }
    if (!$fields) json_out(422, ['error' => 'validation', 'message' => 'Nothing to update']);
    $params[] = (int)$um[1];
    Db::pdo()->prepare('UPDATE pos_staff SET ' . implode(',', $fields) . ' WHERE id=?')->execute($params);
    json_out(200, ['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/pos/admin/users/([0-9]+)$#', $path, $um)) {
    $requirePosAdmin();
    Db::pdo()->prepare("DELETE FROM pos_staff WHERE id=?")->execute([(int)$um[1]]);
    json_out(200, ['ok' => true]);
}

json_out(404, ['error' => 'not_found', 'path' => $path]);
