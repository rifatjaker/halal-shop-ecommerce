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
 *   POST /api/admin/auth/login          { email, password } → { token, user }
 *   POST /api/admin/auth/change-password (admin Bearer) → password updated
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

require __DIR__ . '/bootstrap.php';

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

function require_ec_admin_claims(array $cfg): array
{
    $token = bearer_token();
    if (!$token) {
        json_out(401, ['error' => 'auth', 'message' => 'Admin login required']);
    }

    try {
        $claims = Jwt::verify($token, $cfg['audiences']['admin']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid or expired admin session']);
    }
    if (($claims['role'] ?? '') !== 'admin' || (int)($claims['sub'] ?? 0) < 1) {
        json_out(403, ['error' => 'forbidden', 'message' => 'EC admin permission required']);
    }
    return $claims;
}

function social_link_response(array $link): array
{
    return [
        'id' => (int)$link['id'],
        'label' => $link['label'],
        'icon' => $link['icon'],
        'url' => $link['url'],
        'sortOrder' => (int)$link['sort_order'],
    ];
}

function validated_social_link_input(array $body): array
{
    $label = trim((string)($body['label'] ?? ''));
    $icon = trim((string)($body['icon'] ?? ''));
    $url = trim((string)($body['url'] ?? ''));
    $sortOrder = filter_var($body['sortOrder'] ?? 0, FILTER_VALIDATE_INT);
    $labelLength = preg_match_all('/./us', $label, $matches);

    if ($labelLength === false || $labelLength < 1 || $labelLength > 80) {
        json_out(422, ['error' => 'validation', 'message' => 'Platform name must be 1-80 characters']);
    }
    if ($icon === '' || strlen($icon) > 32) {
        json_out(422, ['error' => 'validation', 'message' => 'A valid icon is required']);
    }
    if (
        strlen($url) > 2048 ||
        filter_var($url, FILTER_VALIDATE_URL) === false
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Enter a valid social link URL']);
    }
    $urlParts = parse_url($url);
    if (
        !is_array($urlParts) ||
        !in_array(strtolower((string)($urlParts['scheme'] ?? '')), ['http', 'https'], true) ||
        empty($urlParts['host']) ||
        isset($urlParts['user']) ||
        isset($urlParts['pass'])
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Social link URLs must use http or https']);
    }
    if ($sortOrder === false || $sortOrder < 0 || $sortOrder > 65535) {
        json_out(422, ['error' => 'validation', 'message' => 'Display order must be between 0 and 65535']);
    }

    return ['label' => $label, 'icon' => $icon, 'url' => $url, 'sortOrder' => $sortOrder];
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
    $branchCode = strtoupper(trim((string)($b['branchCode'] ?? 'BRANCH-1')));
    $password = (string)($b['password'] ?? '');

    if ($staffId === '' || $password === '') {
        json_out(422, ['error' => 'validation', 'message' => 'Staff ID and password are required']);
    }
    if (strlen($password) > 128) {
        json_out(422, ['error' => 'validation', 'message' => 'Password too long']);
    }

    $stmt = Db::pdo()->prepare(
        'SELECT s.id, s.branch_id, s.staff_code, s.full_name, s.role, s.password_hash, s.is_active,
                b.branch_code, b.name AS branch_name, b.address AS branch_address, b.phone AS branch_phone
           FROM pos_staff s
           JOIN branches b ON b.id = s.branch_id
          WHERE s.staff_code = ? AND b.branch_code = ? AND b.is_active = 1
          LIMIT 1'
    );
    $stmt->execute([$staffId, $branchCode]);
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
        'branch_id' => (int)$staff['branch_id'],
        'branch_code' => $staff['branch_code'],
        'branch_name' => $staff['branch_name'],
        'branch_address' => $staff['branch_address'],
        'branch_phone' => $staff['branch_phone'],
    ], $cfg['audiences']['pos']);

    // audit log (jti enables revocation checks later)
    $JwtPayload = Jwt::payloadOf($token);
    Db::pdo()->prepare('INSERT INTO pos_login_audit (branch_id, staff_id, jti, ip) VALUES (?, ?, ?, ?)')
        ->execute([$staff['branch_id'], $staff['id'], $JwtPayload['jti'], $_SERVER['REMOTE_ADDR'] ?? '']);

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
            'branchId' => (int)$staff['branch_id'],
            'branchCode' => $staff['branch_code'],
            'branchName' => $staff['branch_name'],
            'branchAddress' => $staff['branch_address'] ?? '',
            'branchPhone' => $staff['branch_phone'] ?? '',
        ],
        'expiresIn' => $cfg['jwt']['ttl'],
    ]);
}

/* POST /api/admin/auth/login — ecommerce admin login (audience "admin") */
if ($method === 'POST' && $path === '/api/admin/auth/login') {
    $body = json_body();
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    if ($email === '' || $password === '') {
        json_out(422, ['error' => 'validation', 'message' => 'Email and password are required']);
    }
    if (
        strlen($email) > 120 ||
        strlen($password) > 128 ||
        filter_var($email, FILTER_VALIDATE_EMAIL) === false
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid email or password format']);
    }

    $stmt = Db::pdo()->prepare(
        'SELECT id, email, full_name, role, password_hash, is_active
           FROM admin_users
          WHERE LOWER(email) = ?
          LIMIT 1'
    );
    $stmt->execute([$email]);
    $admin = $stmt->fetch();
    $okPassword = $admin && password_verify($password, $admin['password_hash']);

    if (!$admin || !$okPassword || !(bool)$admin['is_active']) {
        usleep(150000);
        json_out(401, ['error' => 'auth', 'message' => 'Invalid email or password']);
    }

    $token = Jwt::issue([
        'sub' => (int)$admin['id'],
        'email' => $admin['email'],
        'name' => $admin['full_name'],
        'role' => $admin['role'],
    ], $cfg['audiences']['admin']);

    json_out(200, [
        'token' => $token,
        'user' => [
            'id' => (int)$admin['id'],
            'email' => $admin['email'],
            'name' => $admin['full_name'],
            'role' => $admin['role'],
        ],
        'expiresIn' => $cfg['jwt']['ttl'],
    ]);
}

/* POST /api/admin/auth/change-password — authenticated EC admin only */
if ($method === 'POST' && $path === '/api/admin/auth/change-password') {
    $token = bearer_token();
    if (!$token) {
        json_out(401, ['error' => 'auth', 'message' => 'Admin login required']);
    }

    try {
        $claims = Jwt::verify($token, $cfg['audiences']['admin']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid or expired admin session']);
    }
    if (($claims['role'] ?? '') !== 'admin' || (int)($claims['sub'] ?? 0) < 1) {
        json_out(403, ['error' => 'forbidden', 'message' => 'EC admin permission required']);
    }

    $body = json_body();
    $currentPassword = (string)($body['currentPassword'] ?? '');
    $newPassword = (string)($body['newPassword'] ?? '');
    if ($currentPassword === '' || $newPassword === '') {
        json_out(422, ['error' => 'validation', 'message' => 'Current and new passwords are required']);
    }
    if (strlen($currentPassword) > 128 || strlen($newPassword) < 12 || strlen($newPassword) > 72) {
        json_out(422, ['error' => 'validation', 'message' => 'New password must be 12-72 bytes']);
    }
    if (hash_equals($currentPassword, $newPassword)) {
        json_out(422, ['error' => 'validation', 'message' => 'New password must differ from the current password']);
    }

    $stmt = Db::pdo()->prepare(
        'SELECT password_hash, is_active
           FROM admin_users
          WHERE id = ?
          LIMIT 1'
    );
    $stmt->execute([(int)$claims['sub']]);
    $admin = $stmt->fetch();
    if (!$admin || !(bool)$admin['is_active']) {
        json_out(401, ['error' => 'auth', 'message' => 'Admin account is unavailable']);
    }
    if (!password_verify($currentPassword, $admin['password_hash'])) {
        usleep(150000);
        json_out(422, ['error' => 'auth', 'message' => 'Current password is incorrect']);
    }

    $passwordHash = password_hash($newPassword, PASSWORD_DEFAULT);
    if ($passwordHash === false) {
        json_out(500, ['error' => 'server', 'message' => 'Could not update password']);
    }
    $update = Db::pdo()->prepare(
        'UPDATE admin_users
            SET password_hash = ?
          WHERE id = ? AND is_active = 1 AND password_hash = ?'
    );
    $update->execute([$passwordHash, (int)$claims['sub'], $admin['password_hash']]);
    if ($update->rowCount() !== 1) {
        json_out(401, ['error' => 'auth', 'message' => 'Admin account is unavailable']);
    }

    json_out(200, ['message' => 'Password changed successfully']);
}

/* EC admin-managed social links */
if ($path === '/api/admin/social-links' && $method === 'GET') {
    require_ec_admin_claims($cfg);
    $links = Db::pdo()->query(
        'SELECT id, label, icon, url, sort_order
           FROM ecommerce_social_links
          ORDER BY sort_order, id'
    )->fetchAll();
    json_out(200, ['links' => array_map('social_link_response', $links)]);
}

if ($path === '/api/admin/social-links' && $method === 'POST') {
    require_ec_admin_claims($cfg);
    $link = validated_social_link_input(json_body());
    $stmt = Db::pdo()->prepare(
        'INSERT INTO ecommerce_social_links (label, icon, url, sort_order)
         VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([$link['label'], $link['icon'], $link['url'], $link['sortOrder']]);
    $link['id'] = (int)Db::pdo()->lastInsertId();
    json_out(201, ['link' => $link]);
}

if (
    in_array($method, ['PUT', 'PATCH'], true) &&
    preg_match('#^/api/admin/social-links/([1-9][0-9]*)$#', $path, $socialMatch)
) {
    require_ec_admin_claims($cfg);
    $id = (int)$socialMatch[1];
    $link = validated_social_link_input(json_body());
    $stmt = Db::pdo()->prepare(
        'UPDATE ecommerce_social_links
            SET label = ?, icon = ?, url = ?, sort_order = ?
          WHERE id = ?'
    );
    $stmt->execute([$link['label'], $link['icon'], $link['url'], $link['sortOrder'], $id]);
    if ($stmt->rowCount() !== 1) {
        $exists = Db::pdo()->prepare('SELECT 1 FROM ecommerce_social_links WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) {
            json_out(404, ['error' => 'not_found', 'message' => 'Social link not found']);
        }
    }
    $link['id'] = $id;
    json_out(200, ['link' => $link]);
}

if (
    $method === 'DELETE' &&
    preg_match('#^/api/admin/social-links/([1-9][0-9]*)$#', $path, $socialMatch)
) {
    require_ec_admin_claims($cfg);
    $stmt = Db::pdo()->prepare('DELETE FROM ecommerce_social_links WHERE id = ?');
    $stmt->execute([(int)$socialMatch[1]]);
    if ($stmt->rowCount() !== 1) {
        json_out(404, ['error' => 'not_found', 'message' => 'Social link not found']);
    }
    json_out(200, ['message' => 'Social link deleted']);
}

if (
    $path === '/api/admin/customer-care-settings' &&
    in_array($method, ['GET', 'PUT'], true)
) {
    $claims = require_ec_admin_claims($cfg);
    $pdo = Db::pdo();

    if ($method === 'PUT') {
        $body = json_body();
        $certificateUrl = trim((string)($body['halalCertificateUrl'] ?? ''));
        $contactPhone = trim((string)($body['contactPhone'] ?? ''));
        $whatsappUrl = trim((string)($body['whatsappUrl'] ?? ''));

        if (
            strlen($certificateUrl) > 2048 ||
            ($certificateUrl !== '' && !filter_var($certificateUrl, FILTER_VALIDATE_URL))
        ) {
            json_out(422, ['error' => 'validation', 'message' => 'Enter a valid public certificate URL']);
        }
        $certificateParts = $certificateUrl === '' ? [] : parse_url($certificateUrl);
        if (
            $certificateUrl !== '' &&
            (!is_array($certificateParts) ||
             strtolower((string)($certificateParts['scheme'] ?? '')) !== 'https' ||
             empty($certificateParts['host']) ||
             isset($certificateParts['user']) ||
             isset($certificateParts['pass']))
        ) {
            json_out(422, ['error' => 'validation', 'message' => 'Certificate URL must use HTTPS']);
        }
        if (
            strlen($contactPhone) > 32 ||
            ($contactPhone !== '' &&
             (!preg_match('/^[+0-9().\-\s]+$/D', $contactPhone) || !preg_match('/[0-9]/', $contactPhone)))
        ) {
            json_out(422, ['error' => 'validation', 'message' => 'Enter a valid contact phone number']);
        }
        if (
            strlen($whatsappUrl) > 2048 ||
            ($whatsappUrl !== '' && !filter_var($whatsappUrl, FILTER_VALIDATE_URL))
        ) {
            json_out(422, ['error' => 'validation', 'message' => 'Enter a valid WhatsApp URL']);
        }
        $whatsappParts = $whatsappUrl === '' ? [] : parse_url($whatsappUrl);
        if (
            $whatsappUrl !== '' &&
            (!is_array($whatsappParts) ||
             strtolower((string)($whatsappParts['scheme'] ?? '')) !== 'https' ||
             empty($whatsappParts['host']) ||
             isset($whatsappParts['user']) ||
             isset($whatsappParts['pass']))
        ) {
            json_out(422, ['error' => 'validation', 'message' => 'WhatsApp URL must use HTTPS']);
        }

        $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo'));
        $update = $pdo->prepare(
            'UPDATE ecommerce_customer_care_settings
                SET halal_certificate_url = ?, contact_phone = ?, whatsapp_url = ?, updated_by = ?, updated_at = ?
              WHERE id = 1'
        );
        $update->execute([
            $certificateUrl,
            $contactPhone,
            $whatsappUrl,
            (int)$claims['sub'],
            $now->format('Y-m-d H:i:s'),
        ]);
    }

    $settings = $pdo->query(
        'SELECT halal_certificate_url, contact_phone, whatsapp_url, updated_at
           FROM ecommerce_customer_care_settings
          WHERE id = 1'
    )->fetch();
    if (!$settings) {
        app_log('ecommerce-settings', ['error' => 'customer_care_settings_missing']);
        json_out(500, ['error' => 'server', 'message' => 'Customer Care settings are not configured']);
    }
    json_out(200, ['settings' => [
        'halalCertificateUrl' => $settings['halal_certificate_url'],
        'contactPhone' => $settings['contact_phone'],
        'whatsappUrl' => $settings['whatsapp_url'],
        'updatedAt' => $settings['updated_at'],
    ]]);
}

if ($method === 'GET' && $path === '/api/admin/customers') {
    require_ec_admin_claims($cfg);

    $pageInput = $_GET['page'] ?? '1';
    $searchInput = $_GET['search'] ?? '';
    if (
        (!is_string($pageInput) && !is_int($pageInput)) ||
        (!is_string($searchInput) && !is_int($searchInput))
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid customer-list filters']);
    }
    $page = filter_var($pageInput, FILTER_VALIDATE_INT);
    $search = trim((string)$searchInput);
    $searchLength = preg_match_all('/./us', $search);
    if ($page === false || $page < 1 || $page > 1000000) {
        json_out(422, ['error' => 'validation', 'message' => 'Page must be a positive integer']);
    }
    if ($searchLength === false || $searchLength > 120) {
        json_out(422, ['error' => 'validation', 'message' => 'Search text must be 120 characters or fewer']);
    }

    $pdo = Db::pdo();
    $where = $search === '' ? '' : ' WHERE full_name LIKE ? OR email LIKE ?';
    $count = $pdo->prepare('SELECT COUNT(*) FROM ecommerce_customers' . $where);
    if ($search === '') {
        $count->execute();
    } else {
        $pattern = '%' . $search . '%';
        $count->execute([$pattern, $pattern]);
    }
    $total = (int)$count->fetchColumn();
    $pageSize = 25;
    $totalPages = max(1, (int)ceil($total / $pageSize));
    $page = min($page, $totalPages);
    $offset = ($page - 1) * $pageSize;

    $stmt = $pdo->prepare(
        'SELECT id, full_name, email, is_active, created_at
           FROM ecommerce_customers' . $where . '
          ORDER BY created_at DESC, id DESC
          LIMIT ? OFFSET ?'
    );
    if ($search === '') {
        $stmt->bindValue(1, $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(2, $offset, PDO::PARAM_INT);
    } else {
        $pattern = '%' . $search . '%';
        $stmt->bindValue(1, $pattern, PDO::PARAM_STR);
        $stmt->bindValue(2, $pattern, PDO::PARAM_STR);
        $stmt->bindValue(3, $pageSize, PDO::PARAM_INT);
        $stmt->bindValue(4, $offset, PDO::PARAM_INT);
    }
    $stmt->execute();
    $customers = array_map(
        static fn(array $customer): array => [
            'id' => (int)$customer['id'],
            'name' => $customer['full_name'],
            'email' => $customer['email'],
            'isActive' => (bool)$customer['is_active'],
            'createdAt' => $customer['created_at'],
        ],
        $stmt->fetchAll()
    );
    json_out(200, [
        'customers' => $customers,
        'page' => $page,
        'pageSize' => $pageSize,
        'total' => $total,
        'totalPages' => $totalPages,
    ]);
}

if (
    $path === '/api/admin/delivery-settings' &&
    in_array($method, ['GET', 'PUT'], true)
) {
    $claims = require_ec_admin_claims($cfg);
    $pdo = Db::pdo();

    if ($method === 'GET') {
        $settings = $pdo->query(
            'SELECT delivery_fee, free_delivery_threshold, updated_at
               FROM ecommerce_delivery_settings
              WHERE id = 1'
        )->fetch();
        if (!$settings) {
            app_log('ecommerce-settings', ['error' => 'delivery_settings_missing']);
            json_out(500, ['error' => 'server', 'message' => 'Delivery pricing is not configured']);
        }
        json_out(200, ['settings' => [
            'deliveryFee' => (int)$settings['delivery_fee'],
            'freeDeliveryThreshold' => (int)$settings['free_delivery_threshold'],
            'updatedAt' => $settings['updated_at'],
        ]]);
    }

    $body = json_body();
    $deliveryFee = filter_var($body['deliveryFee'] ?? null, FILTER_VALIDATE_INT);
    $freeDeliveryThreshold = filter_var($body['freeDeliveryThreshold'] ?? null, FILTER_VALIDATE_INT);
    if (
        $deliveryFee === false || $deliveryFee < 0 || $deliveryFee > 1000000 ||
        $freeDeliveryThreshold === false || $freeDeliveryThreshold < 0 || $freeDeliveryThreshold > 1000000
    ) {
        json_out(422, [
            'error' => 'validation',
            'message' => 'Delivery fee and free-delivery threshold must be whole yen amounts between 0 and 1,000,000',
        ]);
    }

    $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo'));
    $stmt = $pdo->prepare(
        'UPDATE ecommerce_delivery_settings
            SET delivery_fee = ?, free_delivery_threshold = ?, updated_by = ?, updated_at = ?
          WHERE id = 1'
    );
    $stmt->execute([
        $deliveryFee,
        $freeDeliveryThreshold,
        (int)$claims['sub'],
        $now->format('Y-m-d H:i:s'),
    ]);
    $settings = $pdo->query(
        'SELECT delivery_fee, free_delivery_threshold, updated_at
           FROM ecommerce_delivery_settings
          WHERE id = 1'
    )->fetch();
    if (!$settings) {
        app_log('ecommerce-settings', ['error' => 'delivery_settings_missing_on_update']);
        json_out(500, ['error' => 'server', 'message' => 'Delivery pricing could not be saved']);
    }
    json_out(200, ['settings' => [
        'deliveryFee' => (int)$settings['delivery_fee'],
        'freeDeliveryThreshold' => (int)$settings['free_delivery_threshold'],
        'updatedAt' => $settings['updated_at'],
    ]]);
}

if ($method === 'GET' && $path === '/api/admin/orders/stats') {
    require_ec_admin_claims($cfg);
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Tokyo'));
    $start = $today->format('Y-m-d H:i:s');
    $end = $today->modify('+1 day')->format('Y-m-d H:i:s');
    $pdo = Db::pdo();

    $countStmt = $pdo->prepare('SELECT COUNT(*) FROM ecommerce_orders WHERE created_at >= ? AND created_at < ?');
    $countStmt->execute([$start, $end]);
    $todayOrders = (int)$countStmt->fetchColumn();

    $deliveryStmt = $pdo->prepare('SELECT COUNT(*) FROM ecommerce_orders WHERE delivered_at >= ? AND delivered_at < ?');
    $deliveryStmt->execute([$start, $end]);
    $todayDeliveries = (int)$deliveryStmt->fetchColumn();

    $received = [
        'cod' => ['amount' => 0, 'count' => 0],
        'paypay' => ['amount' => 0, 'count' => 0],
    ];
    $receivedStmt = $pdo->prepare(
        'SELECT payment_method, COUNT(*) AS order_count, COALESCE(SUM(total), 0) AS amount
           FROM ecommerce_orders
          WHERE payment_status = "received"
            AND payment_received_at >= ? AND payment_received_at < ?
          GROUP BY payment_method'
    );
    $receivedStmt->execute([$start, $end]);
    foreach ($receivedStmt->fetchAll() as $row) {
        $methodKey = $row['payment_method'];
        if (isset($received[$methodKey])) {
            $received[$methodKey] = [
                'amount' => (int)$row['amount'],
                'count' => (int)$row['order_count'],
            ];
        }
    }

    $statusCounts = ['all' => 0, 'pending' => 0, 'delivery' => 0, 'rejected' => 0];
    foreach ($pdo->query('SELECT status, COUNT(*) AS order_count FROM ecommerce_orders GROUP BY status')->fetchAll() as $row) {
        $count = (int)$row['order_count'];
        $statusCounts['all'] += $count;
        if (in_array($row['status'], ['pending', 'confirmed', 'out_for_delivery'], true)) {
            $statusCounts['pending'] += $count;
        } elseif ($row['status'] === 'delivered') {
            $statusCounts['delivery'] += $count;
        } elseif ($row['status'] === 'rejected') {
            $statusCounts['rejected'] += $count;
        }
    }

    json_out(200, [
        'todayOrders' => $todayOrders,
        'todayDeliveries' => $todayDeliveries,
        'todayReceived' => $received,
        'statusCounts' => $statusCounts,
    ]);
}

if ($method === 'GET' && $path === '/api/admin/orders') {
    require_ec_admin_claims($cfg);
    $view = trim((string)($_GET['view'] ?? 'all'));
    $where = match ($view) {
        'all' => '1 = 1',
        'pending' => 'o.status IN ("pending", "confirmed", "out_for_delivery")',
        'delivery' => 'o.status = "delivered"',
        'rejected' => 'o.status = "rejected"',
        default => null,
    };
    if ($where === null) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid order list view']);
    }

    $fromDate = trim((string)($_GET['from'] ?? ''));
    $toDate = trim((string)($_GET['to'] ?? ''));
    if (($fromDate === '') !== ($toDate === '')) {
        json_out(422, ['error' => 'validation', 'message' => 'Both start and end dates are required']);
    }

    $dateCondition = '';
    $dateParams = [];
    if ($fromDate !== '') {
        $timezone = new DateTimeZone('Asia/Tokyo');
        $from = DateTimeImmutable::createFromFormat('!Y-m-d', $fromDate, $timezone);
        $to = DateTimeImmutable::createFromFormat('!Y-m-d', $toDate, $timezone);
        $fromErrors = DateTimeImmutable::getLastErrors();
        $validFrom = $from !== false &&
            ($fromErrors === false || ($fromErrors['warning_count'] === 0 && $fromErrors['error_count'] === 0)) &&
            $from->format('Y-m-d') === $fromDate;
        $toErrors = DateTimeImmutable::getLastErrors();
        $validTo = $to !== false &&
            ($toErrors === false || ($toErrors['warning_count'] === 0 && $toErrors['error_count'] === 0)) &&
            $to->format('Y-m-d') === $toDate;
        if (!$validFrom || !$validTo || $fromDate > $toDate) {
            json_out(422, ['error' => 'validation', 'message' => 'Choose a valid inclusive date range']);
        }
        $dateColumn = $view === 'delivery' ? 'o.delivered_at' : 'o.created_at';
        $dateCondition = " AND $dateColumn >= ? AND $dateColumn < ?";
        $dateParams = [
            $from->format('Y-m-d H:i:s'),
            $to->modify('+1 day')->format('Y-m-d H:i:s'),
        ];
    }
    $sortColumn = $view === 'delivery' ? 'o.delivered_at' : 'o.created_at';

    $stmt = Db::pdo()->prepare(
        'SELECT o.id, o.order_no, o.customer_name, o.email, o.phone, o.postal_code, o.address,
                o.payment_method, o.payment_status, o.status, o.subtotal, o.delivery_fee, o.total,
                o.rejection_reason, o.created_at, o.delivered_at, o.payment_received_at,
                (SELECT COALESCE(SUM(oi.qty), 0) FROM ecommerce_order_items oi WHERE oi.order_id = o.id) AS item_count
           FROM ecommerce_orders o
          WHERE ' . $where . $dateCondition . '
           ORDER BY ' . $sortColumn . ' DESC, o.id DESC
          LIMIT 100'
    );
    $stmt->execute($dateParams);
    $orders = $stmt->fetchAll();
    if ($orders) {
        $orderIds = array_map(static fn(array $order): int => (int)$order['id'], $orders);
        $placeholders = implode(',', array_fill(0, count($orderIds), '?'));
        $itemStmt = Db::pdo()->prepare(
            "SELECT order_id, product_name, qty, unit_price, line_total
               FROM ecommerce_order_items
              WHERE order_id IN ($placeholders)
              ORDER BY id"
        );
        $itemStmt->execute($orderIds);
        $itemsByOrder = [];
        foreach ($itemStmt->fetchAll() as $item) {
            $itemsByOrder[(int)$item['order_id']][] = [
                'name' => $item['product_name'],
                'qty' => (int)$item['qty'],
                'unitPrice' => (int)$item['unit_price'],
                'lineTotal' => (int)$item['line_total'],
            ];
        }
        foreach ($orders as &$order) {
            $orderId = (int)$order['id'];
            $order = [
                'id' => $orderId,
                'orderNo' => $order['order_no'],
                'customerName' => $order['customer_name'],
                'email' => $order['email'],
                'phone' => $order['phone'],
                'postalCode' => $order['postal_code'],
                'address' => $order['address'],
                'paymentMethod' => $order['payment_method'],
                'paymentStatus' => $order['payment_status'],
                'status' => $order['status'],
                'subtotal' => (int)$order['subtotal'],
                'deliveryFee' => (int)$order['delivery_fee'],
                'total' => (int)$order['total'],
                'rejectionReason' => $order['rejection_reason'],
                'createdAt' => $order['created_at'],
                'deliveredAt' => $order['delivered_at'],
                'paymentReceivedAt' => $order['payment_received_at'],
                'itemCount' => (int)$order['item_count'],
                'items' => $itemsByOrder[$orderId] ?? [],
            ];
        }
        unset($order);
    }
    json_out(200, ['orders' => $orders]);
}

if (
    $method === 'POST' &&
    preg_match('#^/api/admin/orders/([1-9][0-9]*)/status$#', $path, $orderStatusMatch)
) {
    $claims = require_ec_admin_claims($cfg);
    $body = json_body();
    $nextStatus = trim((string)($body['status'] ?? ''));
    $reason = trim((string)($body['reason'] ?? ''));
    if (!in_array($nextStatus, ['confirmed', 'out_for_delivery', 'delivered', 'rejected', 'cancelled'], true)) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid order status']);
    }
    if (
        in_array($nextStatus, ['rejected', 'cancelled'], true) &&
        (preg_match_all('/./us', $reason) < 1 || preg_match_all('/./us', $reason) > 500)
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'A reason of 1-500 characters is required']);
    }

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $orderStmt = $pdo->prepare(
            'SELECT status, payment_status, stock_deducted
               FROM ecommerce_orders WHERE id = ? FOR UPDATE'
        );
        $orderStmt->execute([(int)$orderStatusMatch[1]]);
        $order = $orderStmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            json_out(404, ['error' => 'not_found', 'message' => 'Order not found']);
        }
        $transitions = [
            'pending' => ['confirmed', 'rejected', 'cancelled'],
            'confirmed' => ['out_for_delivery', 'rejected', 'cancelled'],
            'out_for_delivery' => ['delivered', 'rejected'],
        ];
        if (!in_array($nextStatus, $transitions[$order['status']] ?? [], true)) {
            $pdo->rollBack();
            json_out(409, ['error' => 'conflict', 'message' => 'This order cannot move to that status']);
        }
        if (in_array($nextStatus, ['rejected', 'cancelled'], true) && $order['payment_status'] === 'received') {
            $pdo->rollBack();
            json_out(409, ['error' => 'conflict', 'message' => 'Received payments must be refunded before rejecting or cancelling this order']);
        }
        $stockDeducted = (int)$order['stock_deducted'];
        if ($stockDeducted === 1 && in_array($nextStatus, ['rejected', 'cancelled'], true)) {
            $itemsStmt = $pdo->prepare(
                'SELECT product_id, qty
                   FROM ecommerce_order_items
                  WHERE order_id = ?
                  ORDER BY product_id
                  FOR UPDATE'
            );
            $itemsStmt->execute([(int)$orderStatusMatch[1]]);
            $restoreStock = $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
            foreach ($itemsStmt->fetchAll() as $item) {
                $restoreStock->execute([(int)$item['qty'], (int)$item['product_id']]);
                if ($restoreStock->rowCount() !== 1) {
                    throw new RuntimeException('Reserved product stock could not be restored');
                }
            }
            $stockDeducted = 0;
        }
        $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo'));
        $timestamp = $now->format('Y-m-d H:i:s');
        $update = $pdo->prepare(
            'UPDATE ecommerce_orders
                SET status = ?, rejection_reason = ?, delivered_at = ?, stock_deducted = ?,
                    updated_at = ?, updated_by = ?
              WHERE id = ?'
        );
        $update->execute([
            $nextStatus,
            in_array($nextStatus, ['rejected', 'cancelled'], true) ? $reason : null,
            $nextStatus === 'delivered' ? $timestamp : null,
            $stockDeducted,
            $timestamp,
            (int)$claims['sub'],
            (int)$orderStatusMatch[1],
        ]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        app_log('ecommerce-orders', ['action' => 'status_update', 'error' => $error->getMessage()]);
        json_out(500, ['error' => 'server', 'message' => 'Could not update order status']);
    }
    json_out(200, ['message' => 'Order status updated', 'status' => $nextStatus]);
}

if (
    $method === 'POST' &&
    preg_match('#^/api/admin/orders/([1-9][0-9]*)/payment$#', $path, $orderPaymentMatch)
) {
    $claims = require_ec_admin_claims($cfg);
    $body = json_body();
    if (($body['status'] ?? '') !== 'received') {
        json_out(422, ['error' => 'validation', 'message' => 'Payment status must be received']);
    }

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $orderStmt = $pdo->prepare(
            'SELECT status, payment_method, payment_status
               FROM ecommerce_orders
              WHERE id = ? FOR UPDATE'
        );
        $orderStmt->execute([(int)$orderPaymentMatch[1]]);
        $order = $orderStmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            json_out(404, ['error' => 'not_found', 'message' => 'Order not found']);
        }
        if ($order['status'] === 'rejected') {
            $pdo->rollBack();
            json_out(409, ['error' => 'conflict', 'message' => 'Rejected orders cannot be marked received']);
        }
        if ($order['payment_method'] === 'cod' && $order['status'] !== 'delivered') {
            $pdo->rollBack();
            json_out(409, ['error' => 'conflict', 'message' => 'Cash on Delivery can be received only after delivery']);
        }
        if ($order['payment_status'] === 'received') {
            $pdo->commit();
            json_out(200, ['message' => 'Payment was already recorded', 'paymentStatus' => 'received']);
        }
        $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo'));
        $timestamp = $now->format('Y-m-d H:i:s');
        $update = $pdo->prepare(
            'UPDATE ecommerce_orders
                SET payment_status = "received", payment_received_at = ?, payment_received_by = ?,
                    updated_at = ?, updated_by = ?
              WHERE id = ?'
        );
        $update->execute([
            $timestamp,
            (int)$claims['sub'],
            $timestamp,
            (int)$claims['sub'],
            (int)$orderPaymentMatch[1],
        ]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        app_log('ecommerce-orders', ['action' => 'payment_update', 'error' => $error->getMessage()]);
        json_out(500, ['error' => 'server', 'message' => 'Could not update payment status']);
    }
    json_out(200, ['message' => 'Payment marked received', 'paymentStatus' => 'received']);
}

/* GET /api/pos/auth/me — verify a POS token */
if ($method === 'GET' && $path === '/api/pos/auth/me') {
    $claims = require_pos_branch_claims($cfg);
    json_out(200, ['staff' => [
        'id'    => $claims['sub'],
        'code'  => $claims['code'],
        'name'  => $claims['name'],
        'role'  => $claims['role'],
        'branchId' => (int)($claims['branch_id'] ?? 0),
        'branchCode' => $claims['branch_code'] ?? '',
        'branchName' => $claims['branch_name'] ?? '',
        'branchAddress' => $claims['branch_address'] ?? '',
        'branchPhone' => $claims['branch_phone'] ?? '',
        'exp'   => $claims['exp'],
    ]]);
}

/* ================= POS catalog (LIVE database — no mock fallback) =================
 * GET /api/pos/categories  (Bearer pos)
 * GET /api/pos/products    (Bearer pos)  ?q=&cat=&barcode=
 * ================================================================================ */
if ($method === 'GET' && ($path === '/api/pos/categories' || $path === '/api/pos/products')) {
    $claims = require_pos_branch_claims($cfg);

    if ($path === '/api/pos/categories') {
        $branchId = (int)($claims['branch_id'] ?? 0);
        $st = Db::pdo()->prepare(
            'SELECT id, slug, name FROM product_categories
              WHERE branch_id = ? ORDER BY id'
        );
        $st->execute([$branchId]);
        $rows = $st->fetchAll();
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
             WHERE p.is_active = 1 AND p.branch_id = ?';
    $args = [(int)($claims['branch_id'] ?? 0)];
    if ($barcode !== '') {
        $sql .= ' AND (p.barcode = ? OR EXISTS (
                        SELECT 1 FROM product_barcodes pb
                         WHERE pb.product_id = p.id AND pb.barcode = ?
                    ))';
        array_push($args, $barcode, $barcode);
    }
    if ($cat !== '') {
        $sql .= ' AND c.slug = ?';
        $args[] = $cat;
    }
    if ($q !== '') {
        $sql .= ' AND (p.name LIKE ? OR p.name_jp LIKE ? OR p.slug LIKE ? OR p.barcode = ?
                      OR EXISTS (SELECT 1 FROM product_barcodes pb
                                  WHERE pb.product_id = p.id AND pb.barcode = ?))';
        $like = '%' . $q . '%';
        array_push($args, $like, $like, $like, $q, $q);
    }
    $sql .= ' ORDER BY p.is_popular DESC, p.id LIMIT 500';

    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    $rows = $st->fetchAll();
    attach_product_barcodes($rows);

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
    $claims = require_pos_branch_claims($cfg);
    if (!in_array($claims['role'] ?? '', ['manager', 'admin'], true)) {
        json_out(403, ['error' => 'forbidden', 'message' => 'Manager role required']);
    }
    return $claims;
}

function require_pos_branch_claims(array $cfg): array
{
    $token = bearer_token();
    if (!$token) json_out(401, ['error' => 'auth', 'message' => 'Missing bearer token']);
    $insertId = null;
    $duplicate = false;
    try {
        $claims = Jwt::verify($token, $cfg['audiences']['pos']);
    } catch (RuntimeException $e) {
        json_out(401, ['error' => 'auth', 'message' => 'Invalid token: ' . $e->getMessage()]);
    }
    $branchId = (int)($claims['branch_id'] ?? 0);
    $staffId = (int)($claims['sub'] ?? 0);
    if ($branchId <= 0 || $staffId <= 0) {
        json_out(403, ['error' => 'forbidden', 'message' => 'Branch context missing']);
    }
    $st = Db::pdo()->prepare(
        'SELECT 1 FROM pos_staff s
          JOIN branches b ON b.id = s.branch_id
         WHERE s.id = ? AND s.branch_id = ? AND s.is_active = 1 AND b.is_active = 1'
    );
    $st->execute([$staffId, $branchId]);
    if (!$st->fetch()) {
        json_out(403, ['error' => 'forbidden', 'message' => 'Branch access denied']);
    }
    return $claims;
}

/* Branch management (admin role). Existing branch users remain branch-scoped;
 * admins can create up to 3 branches and choose the online-fulfillment branch. */
if ($method === 'GET' && $path === '/api/pos/admin/branches') {
    $claims = require_pos_branch_claims($cfg);
    if (($claims['role'] ?? '') !== 'admin') {
        json_out(403, ['error' => 'forbidden', 'message' => 'Admin permission required']);
    }
    $rows = Db::pdo()->query(
        'SELECT id, branch_code, name, address, phone, is_active, is_main, created_at
           FROM branches ORDER BY id'
    )->fetchAll();
    foreach ($rows as &$row) {
        $row['is_active'] = (int)$row['is_active'];
        $row['is_main'] = (int)$row['is_main'];
    }
    unset($row);
    json_out(200, ['branches' => $rows, 'count' => count($rows), 'max' => 3]);
}

if (($method === 'POST' && $path === '/api/pos/admin/branches')
    || ($method === 'PATCH'
        && preg_match('#^/api/pos/admin/branches/(\d+)$#', $path, $m))) {
    $claims = require_pos_branch_claims($cfg);
    if (($claims['role'] ?? '') !== 'admin') {
        json_out(403, ['error' => 'forbidden', 'message' => 'Admin permission required']);
    }

    if ($method === 'PATCH'
        && preg_match('#^/api/pos/admin/branches/(\d+)$#', $path, $m)) {
        $claims = require_pos_branch_claims($cfg);
        if (($claims['role'] ?? '') !== 'admin') {
            json_out(403, ['error' => 'forbidden', 'message' => 'Admin permission required']);
        }
        $id = (int)$m[1];
        $b = json_body();
        $fields = [];
        $params = [];
        if (array_key_exists('isMain', $b) && !is_bool($b['isMain'])) {
            json_out(422, ['error' => 'validation', 'message' => 'Main branch selection must be true or false']);
        }
        $makeMain = ($b['isMain'] ?? false) === true;
        if (array_key_exists('branchCode', $b)) {
            $code = strtoupper(trim((string)$b['branchCode']));
            if (!preg_match('/^[A-Z0-9_-]{2,32}$/', $code)) {
                json_out(422, ['error' => 'validation', 'message' => 'Branch code must be 2-32 letters/numbers']);
            }
            $fields[] = 'branch_code = ?';
            $params[] = $code;
        }
        if (array_key_exists('name', $b)) {
            $name = trim((string)$b['name']);
            if ($name === '' || mb_strlen($name) > 120) {
                json_out(422, ['error' => 'validation', 'message' => 'Branch name is required (max 120)']);
            }
            $fields[] = 'name = ?';
            $params[] = $name;
        }
        if (array_key_exists('address', $b)) {
            $address = trim((string)$b['address']);
            if (mb_strlen($address) > 255) {
                json_out(422, ['error' => 'validation', 'message' => 'Address is too long']);
            }
            $fields[] = 'address = ?';
            $params[] = $address === '' ? null : $address;
        }
        if (array_key_exists('phone', $b)) {
            $phone = trim((string)$b['phone']);
            if (mb_strlen($phone) > 32) {
                json_out(422, ['error' => 'validation', 'message' => 'Phone is too long']);
            }
            $fields[] = 'phone = ?';
            $params[] = $phone === '' ? null : $phone;
        }
        if (array_key_exists('isActive', $b)) {
            if ((int)$id === (int)($claims['branch_id'] ?? 0) && empty($b['isActive'])) {
                json_out(422, [
                    'error' => 'validation',
                    'message' => 'You cannot deactivate your current branch',
                ]);
            }
            $fields[] = 'is_active = ?';
            $params[] = !empty($b['isActive']) ? 1 : 0;
        }
        if (!$fields) {
            if (!$makeMain) {
                json_out(422, ['error' => 'validation', 'message' => 'Nothing to update']);
            }
        }
        if ($makeMain) {
            $fields[] = 'is_main = 1';
        }
        $pdo = Db::pdo();
        $pdo->beginTransaction();
        try {
            $branchRows = $pdo->query(
                'SELECT id, is_main, is_active FROM branches ORDER BY id FOR UPDATE'
            )->fetchAll();
            $branch = null;
            foreach ($branchRows as $row) {
                if ((int)$row['id'] === $id) {
                    $branch = $row;
                    break;
                }
            }
            if (!$branch) {
                $pdo->rollBack();
                json_out(404, ['error' => 'not_found', 'message' => 'Branch not found']);
            }
            $willBeActive = array_key_exists('isActive', $b)
                ? !empty($b['isActive'])
                : !empty($branch['is_active']);
            if ($makeMain && !$willBeActive) {
                $pdo->rollBack();
                json_out(422, ['error' => 'validation', 'message' => 'An inactive branch cannot be the main branch']);
            }
            if (!empty($branch['is_main']) && !$willBeActive && !$makeMain) {
                $pdo->rollBack();
                json_out(422, ['error' => 'validation', 'message' => 'Select another main branch before deactivating this one']);
            }
            if ($makeMain) {
                $clearMain = $pdo->prepare('UPDATE branches SET is_main = 0 WHERE is_main = 1 AND id <> ?');
                $clearMain->execute([$id]);
            }
            $params[] = $id;
            $st = $pdo->prepare(
                'UPDATE branches SET ' . implode(', ', $fields) . ' WHERE id = ?'
            );
            $st->execute($params);
            $pdo->commit();
            $row = $pdo->query('SELECT * FROM branches WHERE id = ' . $id)->fetch();
            json_out(200, ['branch' => $row]);
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            $message = str_contains($e->getMessage(), 'uq_branches_single_main')
                ? 'Main branch selection conflicted; refresh and try again'
                : 'Branch code already exists';
            json_out(409, ['error' => 'conflict', 'message' => $message]);
        }
    }
    $b = json_body();
    $code = strtoupper(trim((string)($b['branchCode'] ?? '')));
    $name = trim((string)($b['name'] ?? ''));
    $address = trim((string)($b['address'] ?? ''));
    $phone = trim((string)($b['phone'] ?? ''));
    $adminCode = strtoupper(trim((string)($b['adminStaffCode'] ?? '')));
    $adminName = trim((string)($b['adminName'] ?? ''));
    $adminPassword = (string)($b['adminPassword'] ?? '');
    if (isset($b['isMain']) && !is_bool($b['isMain'])) {
        json_out(422, ['error' => 'validation', 'message' => 'Main branch selection must be true or false']);
    }
    $requestedMain = ($b['isMain'] ?? false) === true;
    if (!preg_match('/^[A-Z0-9_-]{2,32}$/', $code)) {
        json_out(422, ['error' => 'validation', 'message' => 'Branch code must be 2-32 letters/numbers']);
    }
    if ($name === '' || mb_strlen($name) > 120) {
        json_out(422, ['error' => 'validation', 'message' => 'Branch name is required (max 120)']);
    }
    if (mb_strlen($address) > 255 || mb_strlen($phone) > 32) {
        json_out(422, ['error' => 'validation', 'message' => 'Address or phone is too long']);
    }
    if ($adminCode !== '' || $adminName !== '' || $adminPassword !== '') {
        if (!preg_match('/^[A-Z0-9_-]{2,32}$/', $adminCode)
            || $adminName === '' || strlen($adminPassword) < 4) {
            json_out(422, [
                'error' => 'validation',
                'message' => 'Branch admin ID, name and password (min 4) are required',
            ]);
        }
    }
    $count = (int)Db::pdo()->query('SELECT COUNT(*) FROM branches')->fetchColumn();
    if ($count >= 3) {
        json_out(409, ['error' => 'conflict', 'message' => 'Maximum 3 branches allowed']);
    }
    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $existingBranches = $pdo->query(
            'SELECT id, is_main FROM branches ORDER BY id FOR UPDATE'
        )->fetchAll();
        $hasMain = false;
        foreach ($existingBranches as $branch) {
            if (!empty($branch['is_main'])) {
                $hasMain = true;
                break;
            }
        }
        $makeMain = $requestedMain || !$hasMain;
        if ($makeMain) {
            $pdo->exec('UPDATE branches SET is_main = 0 WHERE is_main = 1');
        }
        $st = $pdo->prepare(
            'INSERT INTO branches (branch_code, name, address, phone, is_main)
             VALUES (?, ?, ?, ?, ?)'
        );
        $st->execute([$code, $name, $address ?: null, $phone ?: null, $makeMain ? 1 : 0]);
        $id = (int)$pdo->lastInsertId();
        $category = $pdo->prepare(
            'INSERT INTO product_categories (branch_id,slug,name)
             VALUES (?, ?, ?)'
        );
        foreach (
            [
                ['most-popular','Most Popular'],
                ['ramadan-special','Ramadan Special'],
                ['meat-fish','Meat & Fish'],
                ['masala-spice','Masala & Spice'],
                ['fruits-vegetables','Fruits & Vegetables'],
                ['cooking','Cooking'],
                ['drinks-beverages','Drinks & Beverages'],
                ['snacks-sweets','Snacks & Sweets'],
                ['beans-dry-fruits','Beans & Dry Fruits'],
            ] as $cat
        ) {
            $category->execute([$id, $cat[0], $cat[1]]);
        }
        if ($adminCode !== '') {
            $staff = $pdo->prepare(
                'INSERT INTO pos_staff
                 (branch_id,staff_code,full_name,role,password_hash,is_active)
                 VALUES (?,?,?,?,?,1)'
            );
            $staff->execute([
                $id, $adminCode, $adminName, 'admin',
                password_hash($adminPassword, PASSWORD_BCRYPT),
            ]);
        }
        $pdo->commit();
        $row = $pdo->query('SELECT * FROM branches WHERE id = ' . $id)->fetch();
        json_out(201, ['branch' => $row]);
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        $message = str_contains($e->getMessage(), 'Maximum 3 branches')
            ? 'Maximum 3 branches allowed'
            : 'Branch code already exists';
        json_out(409, ['error' => 'conflict', 'message' => $message]);
    }
}

if ($method === 'GET' && $path === '/api/pos/dashboard') {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    $pdo = Db::pdo();
    $st = $pdo->prepare(
        'SELECT COUNT(*) AS total,
                COALESCE(SUM(stock <= 0), 0)                    AS out_of_stock,
                COALESCE(SUM(stock > 0 AND stock <= ' . LOW_STOCK_AT . '), 0) AS low_stock
           FROM products WHERE is_active = 1 AND branch_id = ?'
    );
    $st->execute([$branchId]);
    $s = $st->fetch();
    $st = $pdo->prepare(
        'SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total
           FROM sales WHERE branch_id = ? AND DATE(created_at) = CURDATE()'
    );
    $st->execute([$branchId]);
    $t = $st->fetch();
    $st = $pdo->prepare(
        'SELECT p.id, p.name, p.image, p.stock, p.barcode, c.name AS category_name
           FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
          WHERE p.branch_id = ? AND p.is_active = 1 AND p.stock <= ' . LOW_STOCK_AT . '
          ORDER BY p.stock ASC, p.id ASC
          LIMIT 30'
    );
    $st->execute([$branchId]);
    $low = $st->fetchAll();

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
              WHERE branch_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
           GROUP BY payment_method'
        );
        $payStmt->execute([$branchId, $rangeStart, $rangeEnd]);
        $pay = $payStmt->fetchAll();
        $trendStmt = $pdo->prepare(
            'SELECT DATE(created_at) AS d, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE branch_id = ? AND DATE(created_at) >= ? AND DATE(created_at) <= ?
           GROUP BY DATE(created_at) ORDER BY d'
        );
        $trendStmt->execute([$branchId, $rangeStart, $rangeEnd]);
        $week = $trendStmt->fetchAll();
    } else {
        $st = $pdo->prepare(
            'SELECT payment_method, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE branch_id = ? AND DATE(created_at) >= CURDATE() - INTERVAL 6 DAY
           GROUP BY payment_method'
        );
        $st->execute([$branchId]);
        $pay = $st->fetchAll();
        $st = $pdo->prepare(
            'SELECT DATE(created_at) AS d, COUNT(*) AS n, COALESCE(SUM(total), 0) AS t
               FROM sales
              WHERE branch_id = ? AND created_at >= CURDATE() - INTERVAL 6 DAY
           GROUP BY DATE(created_at) ORDER BY d'
        );
        $st->execute([$branchId]);
        $week = $st->fetchAll();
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
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];

    $st = Db::pdo()->prepare(
        'SELECT p.id, p.slug, p.name, p.name_jp, p.barcode, p.price, p.stock,
                p.is_active, p.updated_at,
                c.name AS category_name, c.slug AS category
           FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
          WHERE p.branch_id = ?
          ORDER BY c.name IS NULL, c.name, p.name'
    );
    $st->execute([$branchId]);
    $rows = $st->fetchAll();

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
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    $q   = trim((string)($_GET['q'] ?? ''));
    $cat = trim((string)($_GET['cat'] ?? ''));

    $sql = 'SELECT p.id, p.slug, p.name, p.name_jp, p.category_id, p.sub_category, p.brand,
                   p.weight, p.price, p.price_excl, p.tax_percent, p.old_price, p.image, p.barcode, p.stock, p.rating,
                   p.is_new, p.is_popular, p.is_ramadan, p.is_mini_slider, p.is_active,
                   c.slug AS category, c.name AS category_name
              FROM products p
         LEFT JOIN product_categories c ON c.id = p.category_id
             WHERE p.branch_id = ?';
    $args = [$branchId];
    if ($cat !== '') { $sql .= ' AND c.slug = ?'; $args[] = $cat; }
    if ($q !== '') {
        $sql .= ' AND (p.name LIKE ? OR p.name_jp LIKE ? OR p.slug LIKE ? OR p.barcode = ?
                      OR EXISTS (SELECT 1 FROM product_barcodes pb
                                  WHERE pb.product_id = p.id AND pb.barcode = ?))';
        $like = '%' . $q . '%';
        array_push($args, $like, $like, $like, $q, $q);
    }
    $sql .= ' ORDER BY p.id DESC LIMIT 1000';
    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    $rows = $st->fetchAll();
    attach_product_barcodes($rows);
    json_out(200, ['products' => $rows, 'count' => count($rows)]);
}

/* validate + normalise one product payload; returns [errors, fields, manufacturer_barcodes] */
function product_payload(array $b, bool $creating, int $branchId = 0): array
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
            $c = Db::pdo()->prepare(
                'SELECT id FROM product_categories WHERE id = ?'
                . ($branchId > 0 ? ' AND branch_id = ?' : '')
            );
            $c->execute($branchId > 0 ? [$cid, $branchId] : [$cid]);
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
    if (isset($b['price_excl'])) {
        if (!is_numeric($b['price_excl'])) {
            $errors[] = 'Tax-exclusive price is invalid';
        } else {
            $priceExcl = (float)$b['price_excl'];
            if (!is_finite($priceExcl) || $priceExcl < 0 || $priceExcl > 99999999.99) $errors[] = 'Tax-exclusive price must be between 0 and 99,999,999.99';
            else $f['price_excl'] = round($priceExcl, 2);
        }
    }
    if (isset($b['tax_percent'])) {
        if (!is_numeric($b['tax_percent'])) {
            $errors[] = 'Tax percent is invalid';
        } else {
            $taxPercent = (float)$b['tax_percent'];
            if (!is_finite($taxPercent) || $taxPercent < 0 || $taxPercent > 100) $errors[] = 'Tax percent must be between 0 and 100';
            else $f['tax_percent'] = round($taxPercent, 2);
        }
    }
    if (array_key_exists('price_excl', $b) !== array_key_exists('tax_percent', $b)) {
        $errors[] = 'Tax-exclusive price and tax percent must be provided together';
    } elseif (isset($f['price_excl'], $f['tax_percent'])) {
        $f['price'] = (int)round($f['price_excl'] * (1 + $f['tax_percent'] / 100));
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

    // Primary manufacturer barcode ('' → NULL); JAN/EAN style, unique across products.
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

    $manufacturerBarcodes = null;
    if (array_key_exists('manufacturer_barcodes', $b)) {
        if (!is_array($b['manufacturer_barcodes'])) {
            $errors[] = 'Manufacturer barcodes must be an array';
        } else {
            $manufacturerBarcodes = [];
            foreach ($b['manufacturer_barcodes'] as $raw) {
                $bc = trim((string)$raw);
                if ($bc === '') continue;
                if (!preg_match('/^[\x20-\x7E]{1,48}$/', $bc)) {
                    $errors[] = 'Each manufacturer barcode must be 1–48 printable characters';
                    continue;
                }
                $manufacturerBarcodes[$bc] = $bc;
            }
            $manufacturerBarcodes = array_values($manufacturerBarcodes);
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

    foreach (['is_new', 'is_popular', 'is_ramadan', 'is_mini_slider', 'is_active'] as $k) {
        if (array_key_exists($k, $b)) $f[$k] = !empty($b[$k]) ? 1 : 0;
    }

    return [$errors, $f, $manufacturerBarcodes];
}

function attach_product_barcodes(array &$rows): void
{
    if (!$rows) return;
    $ids = array_values(array_unique(array_map(fn($r) => (int)$r['id'], $rows)));
    $ph = implode(', ', array_fill(0, count($ids), '?'));
    $st = Db::pdo()->prepare(
        'SELECT product_id, barcode FROM product_barcodes
          WHERE product_id IN (' . $ph . ')
          ORDER BY product_id, id'
    );
    $st->execute($ids);
    $map = [];
    foreach ($st->fetchAll() as $r) {
        $map[(int)$r['product_id']][] = $r['barcode'];
    }
    foreach ($rows as &$r) {
        $r['manufacturer_barcodes'] = $map[(int)$r['id']] ?? [];
    }
    unset($r);
}

function manufacturer_barcode_conflict(array $codes, int $excludeId = 0, int $branchId = 0): bool
{
    if (!$codes) return false;
    $ph = implode(', ', array_fill(0, count($codes), '?'));
    $args = $codes;
    $sql = 'SELECT id FROM products WHERE barcode IN (' . $ph . ')';
    if ($branchId > 0) {
        $sql .= ' AND branch_id = ?';
        $args[] = $branchId;
    }
    if ($excludeId > 0) {
        $sql .= ' AND id != ?';
        $args[] = $excludeId;
    }
    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    if ($st->fetch()) return true;

    $args = $codes;
    $sql = 'SELECT id FROM product_barcodes WHERE barcode IN (' . $ph . ')';
    if ($branchId > 0) {
        $sql .= ' AND branch_id = ?';
        $args[] = $branchId;
    }
    if ($excludeId > 0) {
        $sql .= ' AND product_id != ?';
        $args[] = $excludeId;
    }
    $st = Db::pdo()->prepare($sql);
    $st->execute($args);
    return (bool)$st->fetch();
}

function sync_product_barcodes(int $productId, array $codes, int $branchId): void
{
    $codes = array_values(array_unique(array_filter($codes, fn($c) => $c !== '')));
    $pdo = Db::pdo();
    $pdo->prepare(
        'DELETE FROM product_barcodes WHERE product_id = ? AND branch_id = ?'
    )->execute([$productId, $branchId]);
    if (!$codes) return;
    $st = $pdo->prepare(
        'INSERT INTO product_barcodes (branch_id, product_id, barcode) VALUES (?, ?, ?)'
    );
    foreach ($codes as $code) $st->execute([$branchId, $productId, $code]);
}

function product_row(int $id): array
{
    $st = Db::pdo()->prepare('SELECT * FROM products WHERE id = ?');
    $st->execute([$id]);
    $row = $st->fetch();
    $rows = [$row];
    attach_product_barcodes($rows);
    return $rows[0];
}

if ($method === 'POST' && $path === '/api/pos/admin/products') {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    [$errors, $f, $manufacturerBarcodes] = product_payload(json_body(), true, $branchId);
    if (!isset($f['price'])) $errors[] = 'Price is required';
    if (!isset($f['price_excl'], $f['tax_percent'])) $errors[] = 'Tax-exclusive price and tax percent are required';
    if (!isset($f['stock'])) $f['stock'] = 0; // default
    if ($errors) json_out(422, ['error' => 'validation', 'message' => implode(' / ', $errors)]);

    // Reject duplicate product names before any insert. The name is trimmed by
    // product_payload(), so whitespace-only differences are also prevented.
    $st = Db::pdo()->prepare(
        'SELECT id FROM products WHERE branch_id = ? AND LOWER(name) = LOWER(?) LIMIT 1'
    );
    $st->execute([$branchId, $f['name']]);
    if ($st->fetch()) {
        json_out(409, [
            'error' => 'conflict',
            'message' => 'A product with this name already exists',
        ]);
    }

    if ($manufacturerBarcodes !== null && empty($f['barcode']) && $manufacturerBarcodes) {
        $f['barcode'] = $manufacturerBarcodes[0];
    }
    $allBarcodes = array_values(array_unique(array_filter(
        array_merge([$f['barcode'] ?? ''], $manufacturerBarcodes ?? [])
    )));
    if (manufacturer_barcode_conflict($allBarcodes, 0, $branchId)) {
        json_out(409, ['error' => 'conflict', 'message' => 'Manufacturer barcode already used by another product']);
    }

    // slug from the name (fallback random), kept unique
    $base = strtolower(trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower($f['name'])), '-'));
    if ($base === '') $base = 'product';
    $base = substr($base, 0, 140);
    $slug = $base;
    for ($i = 0; $i < 5; $i++) {
        $st = Db::pdo()->prepare('SELECT id FROM products WHERE branch_id = ? AND slug = ?');
        $st->execute([$branchId, $slug]);
        if (!$st->fetch()) break;
        $slug = $base . '-' . substr(bin2hex(random_bytes(2)), 0, 4);
    }
    $f['slug'] = $slug;
    $f['branch_id'] = $branchId;

    $cols = array_keys($f);
    $ph   = implode(', ', array_fill(0, count($cols), '?'));
    $sql  = 'INSERT INTO products (' . implode(', ', $cols) . ') VALUES (' . $ph . ')';
    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare($sql);
        $st->execute(array_values($f));
        $id = (int)$pdo->lastInsertId();
        if ($manufacturerBarcodes !== null) {
            sync_product_barcodes($id, $allBarcodes, $branchId);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    app_log('uploads', ['action' => 'product_create', 'id' => $id, 'name' => $f['name'], 'by' => 'manager']);
    $row = product_row($id);
    json_out(201, ['product' => $row]);
}

if (($method === 'POST' || $method === 'PUT' || $method === 'PATCH')
    && preg_match('#^/api/pos/admin/products/(\d+)$#', $path, $m)) {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    $id = (int)$m[1];
    $st = Db::pdo()->prepare('SELECT id, branch_id, barcode FROM products WHERE id = ?');
    $st->execute([$id]);
    $existing = $st->fetch();
    if (!$existing || (int)$existing['branch_id'] !== $branchId) {
        json_out(404, ['error' => 'not_found', 'message' => "Product #{$id} not found"]);
    }

    [$errors, $f, $manufacturerBarcodes] = product_payload(json_body(), false, $branchId);
    if ($errors) json_out(422, ['error' => 'validation', 'message' => implode(' / ', $errors)]);
    if (!$f) json_out(422, ['error' => 'validation', 'message' => 'No updatable fields in request']);

    if ($manufacturerBarcodes !== null && array_key_exists('barcode', $f)
        && empty($f['barcode']) && $manufacturerBarcodes) {
        $f['barcode'] = $manufacturerBarcodes[0];
    }
    $primaryBarcode = array_key_exists('barcode', $f) ? $f['barcode'] : $existing['barcode'];
    $allBarcodes = array_values(array_unique(array_filter(
        array_merge([$primaryBarcode ?? ''], $manufacturerBarcodes ?? [])
    )));
    if ($manufacturerBarcodes !== null
        && manufacturer_barcode_conflict($allBarcodes, $id, $branchId)) {
        json_out(409, ['error' => 'conflict', 'message' => 'Manufacturer barcode already used by another product']);
    }

    $set = implode(', ', array_map(fn($c) => "$c = ?", array_keys($f)));
    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare("UPDATE products SET $set WHERE id = ? AND branch_id = ?");
        $st->execute([...array_values($f), $id, $branchId]);
        if ($manufacturerBarcodes !== null) {
            sync_product_barcodes($id, $allBarcodes, $branchId);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }

    app_log('uploads', ['action' => 'product_update', 'id' => $id, 'fields' => array_keys($f), 'by' => 'manager']);
    $row = product_row($id);
    json_out(200, ['product' => $row]);
}

/* Atomic restock: increment stock and add new manufacturer packet barcodes. */
if ($method === 'POST'
    && preg_match('#^/api/pos/admin/products/(\d+)/restock$#', $path, $m)) {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    $id = (int)$m[1];
    $b = json_body();
    $quantity = (int)($b['quantity'] ?? 0);
    if ($quantity <= 0) {
        json_out(422, ['error' => 'validation', 'message' => 'Restock quantity must be greater than zero']);
    }

    [$errors, , $manufacturerBarcodes] = product_payload([
        'manufacturer_barcodes' => $b['manufacturer_barcodes'] ?? [],
    ], false);
    if ($errors) json_out(422, ['error' => 'validation', 'message' => implode(' / ', $errors)]);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare(
            'SELECT id, barcode FROM products WHERE id = ? AND branch_id = ? FOR UPDATE'
        );
        $st->execute([$id, $branchId]);
        $existing = $st->fetch();
        if (!$existing) {
            $pdo->rollBack();
            json_out(404, ['error' => 'not_found', 'message' => "Product #{$id} not found"]);
        }

        $codes = $manufacturerBarcodes ?? [];
        if (manufacturer_barcode_conflict($codes, $id, $branchId)) {
            $pdo->rollBack();
            json_out(409, [
                'error' => 'conflict',
                'message' => 'One or more manufacturer barcodes already belong to another product',
            ]);
        }

        $pdo->prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND branch_id = ?')
            ->execute([$quantity, $id, $branchId]);

        $addedBarcodes = 0;
        if ($codes) {
            if (empty($existing['barcode'])) {
                $pdo->prepare(
                    'UPDATE products SET barcode = ? WHERE id = ? AND branch_id = ?'
                )->execute([$codes[0], $id, $branchId]);
            }
            $insert = $pdo->prepare(
                'INSERT IGNORE INTO product_barcodes (branch_id, product_id, barcode)
                 VALUES (?, ?, ?)'
            );
            foreach ($codes as $code) {
                $insert->execute([$branchId, $id, $code]);
                $addedBarcodes += $insert->rowCount();
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    app_log('uploads', [
        'action' => 'product_restock',
        'id' => $id,
        'quantity' => $quantity,
        'barcodes' => count($manufacturerBarcodes ?? []),
        'by' => 'manager',
    ]);
    json_out(200, [
        'product' => product_row($id),
        'added_barcodes' => $addedBarcodes,
    ]);
}

/* ================= POS sale (checkout) =================
 * POST /api/pos/sales  { items: [{id, qty}], paymentMethod, deposit? }
 * → transactional stock decrement + sale record (shared with EC stock)
 * 409 if any item is out of stock / insufficient — no partial writes.
 * ==================================================================== */
if ($method === 'POST' && $path === '/api/pos/sales') {
    $claims = require_pos_branch_claims($cfg);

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
        $branchId = (int)$claims['branch_id'];
        $sel = $pdo->prepare(
            'SELECT id, name, price, stock FROM products
              WHERE id = ? AND branch_id = ? AND is_active = 1 FOR UPDATE'
        );
        $dec = $pdo->prepare(
            'UPDATE products SET stock = stock - ? WHERE id = ? AND branch_id = ?'
        );

        foreach ($items as $it) {
            $id  = (int)($it['id'] ?? 0);
            $qty = (int)($it['qty'] ?? 0);
            if ($id <= 0 || $qty <= 0) {
                throw new DomainException('Invalid item (id/qty)');
            }
            $sel->execute([$id, $branchId]);
            $p = $sel->fetch();
            if (!$p)            throw new DomainException("Product #{$id} not found");
            if ((int)$p['stock'] < $qty) {
                throw new DomainException("Insufficient stock for {$p['name']} (have {$p['stock']}, need {$qty})");
            }
            $dec->execute([$qty, $id, $branchId]);
            $lineItems[] = ['id' => $id, 'qty' => $qty, 'unit_price' => (int)$p['price'], 'name' => $p['name']];
            $total += (int)$p['price'] * $qty;
        }

        $taxIncl = (int)round($total - $total / (1 + TAX_RATE_CALC));
        $receiptNo = 'R-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));

        $pdo->prepare('INSERT INTO sales (branch_id, staff_id, payment_method, total, tax_incl, deposit, change_given, receipt_no)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([
                $branchId, (int)$claims['sub'], $payment, $total, $taxIncl,
                $payment === 'cash' ? $deposit : $total,
                $payment === 'cash' ? max(0, $deposit - $total) : 0,
                $receiptNo,
            ]);
        $saleId = (int)$pdo->lastInsertId();

        $ins = $pdo->prepare(
            'INSERT INTO sale_items (branch_id, sale_id, product_id, qty, unit_price)
             VALUES (?, ?, ?, ?, ?)'
        );
        foreach ($lineItems as $li) {
            $ins->execute([$branchId, $saleId, $li['id'], $li['qty'], $li['unit_price']]);
        }

        $pdo->commit();

        // return fresh stock for the touched products so the register UI syncs
        $st = $pdo->prepare('SELECT id, stock FROM products WHERE id = ? AND branch_id = ?');
        $stocks = [];
        foreach ($lineItems as $li) {
            $st->execute([$li['id'], $branchId]);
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
    $claims = require_pos_branch_claims($cfg);
    $branchId = (int)$claims['branch_id'];

    $period = strtolower(trim((string)($_GET['period'] ?? 'today')));
    $from = trim((string)($_GET['from'] ?? ''));
    $to = trim((string)($_GET['to'] ?? ''));
    $q = trim((string)($_GET['q'] ?? ''));
    $limit = min(100, max(1, (int)($_GET['limit'] ?? 20)));
    $page = max(1, (int)($_GET['page'] ?? 1));
    $offset = ($page - 1) * $limit;

    $where = ['s.branch_id = ?'];
    $args = [$branchId];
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
    $claims = require_pos_branch_claims($cfg);
    $branchId = (int)$claims['branch_id'];

    $saleId = (int)$m[1];
    $st = Db::pdo()->prepare(
        'SELECT s.id, s.receipt_no, s.payment_method, s.total, s.tax_incl, s.deposit,
                s.change_given, s.created_at, st.staff_code AS staff_code
           FROM sales s
      LEFT JOIN pos_staff st ON st.id = s.staff_id
          WHERE s.id = ? AND s.branch_id = ?
          LIMIT 1'
    );
    $st->execute([$saleId, $branchId]);
    $sale = $st->fetch();
    if (!$sale) json_out(404, ['error' => 'not_found', 'message' => 'Sale not found']);

    $st = Db::pdo()->prepare(
        'SELECT si.id, si.qty, si.unit_price, p.name, p.name_jp
           FROM sale_items si
      LEFT JOIN products p ON p.id = si.product_id
          WHERE si.sale_id = ? AND si.branch_id = ?
       ORDER BY si.id'
    );
    $st->execute([$saleId, $branchId]);
    json_out(200, ['sale' => $sale, 'items' => $st->fetchAll()]);
}

if ($method === 'GET' && $path === '/api/pos/sales/recent') {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
    $limit = min(50, max(1, (int)($_GET['limit'] ?? 15)));
    $st = Db::pdo()->prepare(
        'SELECT s.id, s.receipt_no, s.total, s.payment_method, s.created_at,
                st.staff_code AS staff_code,
                (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS line_count
           FROM sales s
      LEFT JOIN pos_staff st ON st.id = s.staff_id
          WHERE s.branch_id = ?
          ORDER BY s.id DESC
          LIMIT ' . $limit
    );
    $st->execute([$branchId]);
    json_out(200, ['sales' => $st->fetchAll()]);
}

/* GET /api/pos/returns/search — find the original sale by receipt no. */
if ($method === 'GET' && $path === '/api/pos/returns/search') {
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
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
          WHERE s.receipt_no = ? AND s.branch_id = ?
          LIMIT 1'
    );
    $st->execute([$receipt, $branchId]);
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
          WHERE si.sale_id = ? AND si.branch_id = ?
       ORDER BY si.id'
    );
    $st->execute([$sale['id'], $branchId]);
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
    $branchId = (int)$claims['branch_id'];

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
        $sel = $pdo->prepare(
            'SELECT id, receipt_no FROM sales WHERE id = ? AND branch_id = ? FOR UPDATE'
        );
        $sel->execute([$saleId, $branchId]);
        $sale = $sel->fetch();
        if (!$sale) throw new DomainException("Sale #{$saleId} not found");

        // lock the sale line → two managers can never return the same unit twice
        $lockItem = $pdo->prepare(
            'SELECT id, product_id, qty, unit_price
               FROM sale_items
              WHERE id = ? AND sale_id = ? AND branch_id = ?
              FOR UPDATE'
        );
        $sumReturned = $pdo->prepare(
            'SELECT COALESCE(SUM(qty), 0) FROM pos_return_items WHERE sale_item_id = ?'
        );
        $prodName = $pdo->prepare(
            'SELECT name FROM products WHERE id = ? AND branch_id = ?'
        );
        $incStock = $pdo->prepare(
            'UPDATE products SET stock = stock + ? WHERE id = ? AND branch_id = ?'
        );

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

            $lockItem->execute([$saleItemId, $saleId, $branchId]);
            $row = $lockItem->fetch();
            if (!$row) {
                throw new DomainException("Sale item #{$saleItemId} does not belong to this sale");
            }

            $prodName->execute([$row['product_id'], $branchId]);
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

            $incStock->execute([$qty, (int)$row['product_id'], $branchId]);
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
            'INSERT INTO pos_returns (branch_id, sale_id, return_no, staff_id, reason, refund_method, total_refunded, tax_refunded)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $branchId, $saleId, $returnNo, (int)$claims['sub'],
            $reason === '' ? null : $reason, $refund, $total, $taxRefund,
        ]);
        $returnId = (int)$pdo->lastInsertId();

        $ins = $pdo->prepare(
            'INSERT INTO pos_return_items (branch_id, return_id, sale_item_id, product_id, qty, unit_price)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        foreach ($lines as $l) {
            $ins->execute([
                $branchId, $returnId, $l['sale_item_id'],
                $l['product_id'], $l['qty'], $l['unit_price'],
            ]);
        }

        $pdo->commit();

        // fresh stock for the touched products so the dashboard syncs
        $st = $pdo->prepare('SELECT id, stock FROM products WHERE id = ? AND branch_id = ?');
        $stocks = [];
        foreach ($lines as $l) {
            $st->execute([$l['product_id'], $branchId]);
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
    $claims = require_manager($cfg);
    $branchId = (int)$claims['branch_id'];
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
          WHERE r.branch_id = ?
          ORDER BY r.id DESC
          LIMIT ' . $limit
    );
    $st->execute([$branchId]);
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
    try { $restaurantPosClaims = require_pos_branch_claims($cfg); }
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
    $branchCode = strtoupper(trim((string)($_GET['branchCode'] ?? '')));
    if ($branchCode === '') {
        json_out(422, ['error' => 'validation', 'message' => 'branchCode is required']);
    }
    $branchSt = Db::pdo()->prepare(
        'SELECT id FROM branches WHERE branch_code=? AND is_active=1'
    );
    $branchSt->execute([$branchCode]);
    $branchId = (int)$branchSt->fetchColumn();
    if ($branchId <= 0) {
        json_out(404, ['error' => 'not_found', 'message' => 'Branch not found']);
    }
    $st = Db::pdo()->prepare(
        'SELECT id,name,name_jp,description,price,image_url,category
           FROM restaurant_menu_items
          WHERE branch_id=? AND is_available=1
          ORDER BY sort_order ASC,name ASC'
    );
    $st->execute([$branchId]);
    $rows = $st->fetchAll();
    foreach ($rows as &$row) $row['price'] = (float)$row['price'];
    json_out(200, ['items' => $rows]);
}

if ($method === 'GET' && $path === '/api/restaurant/dashboard') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $pdo = Db::pdo();
    $st = $pdo->prepare("SELECT COUNT(*) AS orders_count, COALESCE(SUM(subtotal),0) AS total FROM restaurant_orders WHERE branch_id=? AND status='checked_out' AND DATE(checked_out_at)=CURDATE()");
    $st->execute([$branchId]); $today = $st->fetch();
    $st = $pdo->prepare("SELECT COUNT(*) AS orders_count FROM restaurant_orders WHERE branch_id=? AND status IN ('new','preparing','ready','served')");
    $st->execute([$branchId]); $active = $st->fetch();
    $st = $pdo->prepare("SELECT COUNT(*) AS tables_count FROM restaurant_tables WHERE branch_id=? AND is_active=1");
    $st->execute([$branchId]); $tables = $st->fetch();
    $st = $pdo->prepare("SELECT COUNT(*) AS items_count FROM restaurant_menu_items WHERE branch_id=? AND is_available=1");
    $st->execute([$branchId]); $menu = $st->fetch();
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
    $stmt = Db::pdo()->prepare(
        'SELECT t.id,t.branch_id,t.table_number,t.qr_token,t.is_active,
                b.name AS branch_name
           FROM restaurant_tables t
           JOIN branches b ON b.id=t.branch_id
          WHERE t.qr_token=?'
    );
    $stmt->execute([$token]);
    $table = $stmt->fetch();
    if (!$table || !(bool)$table['is_active']) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $menuSt = Db::pdo()->prepare(
        'SELECT id,name,name_jp,description,price,image_url,category
           FROM restaurant_menu_items
          WHERE branch_id=? AND is_available=1
          ORDER BY sort_order ASC,name ASC'
    );
    $menuSt->execute([$table['branch_id']]);
    $items = $menuSt->fetchAll();
    foreach ($items as &$item) $item['price'] = (float)$item['price'];
    json_out(200, ['table' => $table, 'items' => $items]);
}

/* Staff-created takeaway / parcel order. No table/session required. */
if ($method === 'POST' && $path === '/api/restaurant/takeaway/orders') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $body = json_body();
    $items = is_array($body['items'] ?? null) ? $body['items'] : [];
    $customerName = trim((string)($body['customerName'] ?? ''));
    $customerPhone = trim((string)($body['customerPhone'] ?? ''));
    $note = trim((string)($body['note'] ?? ''));
    $payment = trim((string)($body['paymentMethod'] ?? 'cash'));
    if (!$items) json_out(422, ['error' => 'validation', 'message' => 'Select at least one menu item']);
    if (!in_array($payment, ['cash','card','emoney','qr'], true)) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid payment method']);
    }
    if (mb_strlen($customerName) > 120 || mb_strlen($customerPhone) > 32 || mb_strlen($note) > 255) {
        json_out(422, ['error' => 'validation', 'message' => 'Customer or note is too long']);
    }

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $subtotal = 0.0;
        $lines = [];
        $menuStmt = $pdo->prepare(
            'SELECT id,name,description,price,is_available
               FROM restaurant_menu_items
              WHERE id=? AND branch_id=?'
        );
        foreach ($items as $input) {
            $id = (int)($input['id'] ?? 0);
            $qty = (int)($input['qty'] ?? 0);
            if ($id <= 0 || $qty <= 0) throw new RuntimeException('Invalid cart item');
            $menuStmt->execute([$id, $branchId]);
            $menu = $menuStmt->fetch();
            if (!$menu || !(bool)$menu['is_available']) throw new RuntimeException('Menu item unavailable');
            $price = (float)$menu['price'];
            $subtotal += $price * $qty;
            $lines[] = [
                'id' => $id,
                'name' => $menu['name'],
                'description' => $menu['description'] ?? '',
                'price' => $price,
                'qty' => $qty,
            ];
        }
        $orderNo = 'TW-' . date('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        $insert = $pdo->prepare(
            'INSERT INTO restaurant_orders
             (branch_id,order_type,table_id,order_no,customer_name,customer_phone,
              customer_note,subtotal,status,payment_method,checked_out_at)
             VALUES (?, "takeaway", NULL, ?, ?, ?, ?, ?, "checked_out", ?, CURRENT_TIMESTAMP)'
        );
        $insert->execute([
            $branchId, $orderNo, $customerName ?: null, $customerPhone ?: null,
            $note ?: null, $subtotal, $payment,
        ]);
        $orderId = (int)$pdo->lastInsertId();
        $itemInsert = $pdo->prepare(
            'INSERT INTO restaurant_order_items
             (branch_id,order_id,menu_item_id,name,description,unit_price,qty,line_total)
             VALUES (?,?,?,?,?,?,?,?)'
        );
        foreach ($lines as $line) {
            $itemInsert->execute([
                $branchId, $orderId, $line['id'], $line['name'],
                $line['description'], $line['price'], $line['qty'],
                $line['price'] * $line['qty'],
            ]);
        }
        $pdo->commit();
        json_out(201, [
            'order' => [
                'id' => $orderId,
                'branch_id' => $branchId,
                'order_type' => 'takeaway',
                'order_no' => $orderNo,
                'customer_name' => $customerName ?: null,
                'customer_phone' => $customerPhone ?: null,
                'customer_note' => $note ?: null,
                'subtotal' => $subtotal,
                'status' => 'checked_out',
                'payment_method' => $payment,
                'created_at' => date('c'),
                'items' => array_map(
                    static fn($line) => [
                        'name' => $line['name'],
                        'description' => $line['description'],
                        'qty' => $line['qty'],
                        'unit_price' => $line['price'],
                        'line_total' => $line['price'] * $line['qty'],
                    ],
                    $lines
                ),
            ],
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(422, ['error' => 'validation', 'message' => $e->getMessage()]);
    }
}

if ($method === 'POST' && $path === '/api/restaurant/orders') {
    $body = json_body();
    $tableToken = trim((string)($body['tableToken'] ?? ''));
    $items = is_array($body['items'] ?? null) ? $body['items'] : [];
    $note = trim((string)($body['note'] ?? ''));
    if ($tableToken === '') json_out(422, ['error' => 'validation', 'message' => 'Table is required']);
    if (!$items && $note === '') json_out(422, ['error' => 'validation', 'message' => 'Select a menu item or enter a kitchen note']);

    $stmt = Db::pdo()->prepare(
        'SELECT id,branch_id,table_number,is_active FROM restaurant_tables WHERE qr_token=?'
    );
    $stmt->execute([$tableToken]);
    $table = $stmt->fetch();
    if (!$table || !(bool)$table['is_active']) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $subtotal = 0.0;
        $lines = [];
        $menuStmt = $pdo->prepare(
            'SELECT id,name,description,price,is_available FROM restaurant_menu_items
              WHERE id=? AND branch_id=?'
        );
        foreach ($items as $input) {
            $id = (int)($input['id'] ?? 0);
            $qty = (int)($input['qty'] ?? 0);
            if ($id <= 0 || $qty <= 0) throw new RuntimeException('Invalid cart item');
            $menuStmt->execute([$id, (int)$table['branch_id']]);
            $menu = $menuStmt->fetch();
            if (!$menu || !(bool)$menu['is_available']) throw new RuntimeException('Menu item unavailable');
            $price = (float)$menu['price'];
            $subtotal += $price * $qty;
            $lines[] = [
                'id' => $id,
                'name' => $menu['name'],
                'description' => $menu['description'] ?? '',
                'price' => $price,
                'qty' => $qty,
            ];
        }
        $orderNo = 'R-' . date('Ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        $sessionStmt = $pdo->prepare(
            'SELECT id FROM restaurant_sessions
              WHERE table_id=? AND branch_id=? AND status IN ("open","bill_requested")
              ORDER BY id DESC LIMIT 1'
        );
        $sessionStmt->execute([(int)$table['id'], (int)$table['branch_id']]);
        $session = $sessionStmt->fetch();
        if (!$session) {
            $pdo->prepare(
                'INSERT INTO restaurant_sessions (branch_id,table_id,status)
                 VALUES (?,?,"open")'
            )->execute([(int)$table['branch_id'], (int)$table['id']]);
            $sessionId = (int)$pdo->lastInsertId();
        } else {
            $sessionId = (int)$session['id'];
        }
        $insert = $pdo->prepare(
            'INSERT INTO restaurant_orders
             (branch_id,table_id,session_id,order_no,customer_note,subtotal,status)
             VALUES (?,?,?,?,?,?, "new")'
        );
        $insert->execute([
            (int)$table['branch_id'], (int)$table['id'], $sessionId,
            $orderNo, trim((string)($body['note'] ?? '')) ?: null, $subtotal,
        ]);
        $orderId = (int)$pdo->lastInsertId();
        $itemInsert = $pdo->prepare(
            'INSERT INTO restaurant_order_items
             (branch_id,order_id,menu_item_id,name,description,unit_price,qty,line_total)
             VALUES (?,?,?,?,?,?,?,?)'
        );
        foreach ($lines as $line) {
            $itemInsert->execute([
                (int)$table['branch_id'], $orderId, $line['id'], $line['name'],
                $line['description'], $line['price'], $line['qty'],
                $line['price'] * $line['qty'],
            ]);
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
    $tableStmt = Db::pdo()->prepare(
        'SELECT id,branch_id,table_number FROM restaurant_tables
          WHERE qr_token=? AND is_active=1'
    );
    $tableStmt->execute([$tableToken]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare(
        'SELECT id FROM restaurant_sessions
          WHERE table_id=? AND branch_id=? AND status IN ("open","bill_requested")
          ORDER BY id DESC LIMIT 1'
    );
    $sessionStmt->execute([(int)$table['id'], (int)$table['branch_id']]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active table session']);
    Db::pdo()->prepare(
        'UPDATE restaurant_sessions SET status="bill_requested",
         bill_requested_at=COALESCE(bill_requested_at,CURRENT_TIMESTAMP)
         WHERE id=? AND branch_id=?'
    )->execute([(int)$session['id'], (int)$table['branch_id']]);
    json_out(200, ['ok' => true, 'tableNumber' => $table['table_number']]);
}

if ($method === 'GET' && $path === '/api/restaurant/sessions') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $st = Db::pdo()->prepare("
        SELECT s.id,s.status,s.bill_requested_at,t.id AS table_id,t.table_number,
               COALESCE(SUM(o.subtotal),0) AS subtotal,
               COUNT(o.id) AS order_count
        FROM restaurant_sessions s
        JOIN restaurant_tables t ON t.id=s.table_id
        LEFT JOIN restaurant_orders o ON o.session_id=s.id AND o.status!='cancelled'
        WHERE s.branch_id=? AND s.status IN ('open','bill_requested')
        GROUP BY s.id,t.id,t.table_number,s.status,s.bill_requested_at
        ORDER BY s.status='bill_requested' DESC,s.updated_at DESC
    ");
    $st->execute([$branchId]);
    $rows = $st->fetchAll();
    foreach ($rows as &$row) {
        $row['subtotal'] = (float)$row['subtotal'];
        $row['order_count'] = (int)$row['order_count'];
    }
    json_out(200, ['sessions' => $rows]);
}

if ($method === 'GET' && preg_match('#^/api/restaurant/bills/by-table/(.+)$#', $path, $bm)) {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $tableNumber = urldecode($bm[1]);
    $tableStmt = Db::pdo()->prepare(
        'SELECT id,table_number FROM restaurant_tables
          WHERE table_number=? AND branch_id=?'
    );
    $tableStmt->execute([$tableNumber, $branchId]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare(
        'SELECT id,status,bill_requested_at FROM restaurant_sessions
          WHERE table_id=? AND branch_id=? AND status IN ("open","bill_requested")
          ORDER BY id DESC LIMIT 1'
    );
    $sessionStmt->execute([(int)$table['id'], $branchId]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active bill for this table']);

    $orderStmt = Db::pdo()->prepare(
        'SELECT id,order_no,customer_note,subtotal,status,created_at
           FROM restaurant_orders
          WHERE session_id=? AND branch_id=? AND status!="cancelled"
          ORDER BY created_at'
    );
    $orderStmt->execute([(int)$session['id'], $branchId]);
    $orders = $orderStmt->fetchAll();
    $itemStmt = Db::pdo()->prepare(
        'SELECT name,SUM(qty) AS qty,SUM(line_total) AS line_total
           FROM restaurant_order_items
          WHERE branch_id=? AND order_id IN (
             SELECT id FROM restaurant_orders
              WHERE session_id=? AND branch_id=? AND status!="cancelled"
          ) GROUP BY name ORDER BY name'
    );
    $itemStmt->execute([$branchId, (int)$session['id'], $branchId]);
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
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $tableNumber = urldecode($bc[1]);
    $tableStmt = Db::pdo()->prepare(
        'SELECT id,table_number FROM restaurant_tables
          WHERE table_number=? AND branch_id=?'
    );
    $tableStmt->execute([$tableNumber, $branchId]);
    $table = $tableStmt->fetch();
    if (!$table) json_out(404, ['error' => 'not_found', 'message' => 'Table not found']);
    $sessionStmt = Db::pdo()->prepare(
        'SELECT id,status FROM restaurant_sessions
          WHERE table_id=? AND branch_id=? AND status IN ("open","bill_requested")
          ORDER BY id DESC LIMIT 1'
    );
    $sessionStmt->execute([(int)$table['id'], $branchId]);
    $session = $sessionStmt->fetch();
    if (!$session) json_out(404, ['error' => 'not_found', 'message' => 'No active bill for this table']);

    $pdo = Db::pdo();
    $pdo->beginTransaction();
    try {
        $payment = trim((string)(json_body()['paymentMethod'] ?? 'cash'));
        $itemStmt = $pdo->prepare(
            'SELECT name,SUM(qty) AS qty,SUM(line_total) AS line_total
               FROM restaurant_order_items
              WHERE branch_id=? AND order_id IN (
                 SELECT id FROM restaurant_orders
                  WHERE session_id=? AND branch_id=? AND status!="cancelled"
              ) GROUP BY name ORDER BY name'
        );
        $itemStmt->execute([$branchId, (int)$session['id'], $branchId]);
        $items = $itemStmt->fetchAll();
        $orderStmt = $pdo->prepare(
            'SELECT id,order_no,customer_note,subtotal,status,created_at
               FROM restaurant_orders
              WHERE session_id=? AND branch_id=? AND status!="cancelled"
              ORDER BY created_at'
        );
        $orderStmt->execute([(int)$session['id'], $branchId]);
        $orders = $orderStmt->fetchAll();
        $total = 0.0;
        $notes = [];
        foreach ($orders as &$order) {
            $total += (float)$order['subtotal'];
            if (trim((string)$order['customer_note']) !== '') $notes[] = trim((string)$order['customer_note']);
        }
        $pdo->prepare(
            'UPDATE restaurant_orders SET status="checked_out",payment_method=?,
             checked_out_at=CURRENT_TIMESTAMP
             WHERE session_id=? AND branch_id=? AND status!="cancelled"'
        )->execute([$payment,(int)$session['id'],$branchId]);
        $pdo->prepare(
            'UPDATE restaurant_sessions SET status="checked_out",payment_method=?,
             checked_out_at=CURRENT_TIMESTAMP
             WHERE id=? AND branch_id=?'
        )->execute([$payment,(int)$session['id'],$branchId]);
        $pdo->commit();
        foreach ($items as &$item) { $item['qty']=(int)$item['qty']; $item['line_total']=(float)$item['line_total']; }
        json_out(200, ['table' => $table, 'sessionId' => (int)$session['id'], 'orders' => $orders, 'items' => $items, 'notes' => $notes, 'total' => $total, 'paymentMethod' => $payment]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_out(422, ['error' => 'validation', 'message' => $e->getMessage()]);
    }
}

if ($method === 'GET' && $path === '/api/restaurant/orders') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $status = trim((string)($_GET['status'] ?? ''));
    $sql = "SELECT o.*,t.table_number
              FROM restaurant_orders o
         LEFT JOIN restaurant_tables t ON t.id=o.table_id
             WHERE o.branch_id=?";
    $params = [$branchId];
    if ($status !== '') { $sql .= " AND o.status=?"; $params[] = $status; }
    $sql .= " ORDER BY o.created_at DESC";
    $stmt = Db::pdo()->prepare($sql);
    $stmt->execute($params);
    $orders = $stmt->fetchAll();
    $itemStmt = Db::pdo()->prepare(
        'SELECT name,description,qty,unit_price,line_total
           FROM restaurant_order_items WHERE order_id=? AND branch_id=?'
    );
    foreach ($orders as &$order) {
        $itemStmt->execute([(int)$order['id'], $branchId]);
        $order['items'] = $itemStmt->fetchAll();
        $order['subtotal'] = (float)$order['subtotal'];
    }
    json_out(200, ['orders' => $orders]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/orders/([0-9]+)/status$#', $path, $sm)) {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $status = trim((string)(json_body()['status'] ?? ''));
    if (!in_array($status, ['new','preparing','ready','served','cancelled','checked_out'], true)) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid status']);
    }
    $stmt = Db::pdo()->prepare(
        'UPDATE restaurant_orders SET status=? WHERE id=? AND branch_id=?'
    );
    $stmt->execute([$status, (int)$sm[1], $branchId]);
    json_out(200, ['ok' => true]);
}

if ($method === 'POST' && preg_match('#^/api/restaurant/orders/([0-9]+)/checkout$#', $path, $cm)) {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $body = json_body();
    $payment = trim((string)($body['paymentMethod'] ?? 'cash'));
    $stmt = Db::pdo()->prepare(
        'UPDATE restaurant_orders SET status="checked_out",payment_method=?,
         checked_out_at=CURRENT_TIMESTAMP WHERE id=? AND branch_id=?'
    );
    $stmt->execute([$payment, (int)$cm[1], $branchId]);
    json_out(200, ['ok' => true]);
}

if ($method === 'GET' && $path === '/api/restaurant/tables') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $st = Db::pdo()->prepare(
        'SELECT id,table_number,qr_token,is_active FROM restaurant_tables
          WHERE branch_id=? ORDER BY CAST(table_number AS UNSIGNED),table_number'
    );
    $st->execute([$branchId]);
    $rows = $st->fetchAll();
    json_out(200, ['tables' => $rows]);
}

if ($method === 'POST' && $path === '/api/restaurant/tables') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $body = json_body();
    $number = trim((string)($body['tableNumber'] ?? ''));
    if ($number === '') json_out(422, ['error' => 'validation', 'message' => 'Table number required']);
    $token = sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x',
        random_int(0,0xffff),random_int(0,0xffff),random_int(0,0xffff),
        random_int(0,0xffff),random_int(0,0xffff),random_int(0,0xffff),
        random_int(0,0xffff),random_int(0,0xffff));
    try {
        $stmt = Db::pdo()->prepare(
            'INSERT INTO restaurant_tables (branch_id,table_number,qr_token)
             VALUES (?,?,?)'
        );
        $stmt->execute([$branchId,$number,$token]);
        json_out(201, ['id' => (int)Db::pdo()->lastInsertId(), 'tableNumber' => $number, 'qrToken' => $token]);
    } catch (PDOException $e) { json_out(422, ['error' => 'validation', 'message' => 'Table number or QR token already exists']); }
}

if ($method === 'DELETE' && preg_match('#^/api/restaurant/tables/([0-9]+)$#', $path, $tm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    Db::pdo()->prepare(
        'DELETE FROM restaurant_tables WHERE id=? AND branch_id=?'
    )->execute([(int)$tm[1], $branchId]);
    json_out(200, ['ok' => true]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/tables/([0-9]+)$#', $path, $tm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $number = trim((string)(json_body()['tableNumber'] ?? ''));
    if ($number === '') json_out(422, ['error' => 'validation', 'message' => 'Table number required']);
    try {
        $stmt = Db::pdo()->prepare(
            'UPDATE restaurant_tables SET table_number=? WHERE id=? AND branch_id=?'
        );
        $stmt->execute([$number, (int)$tm[1], $branchId]);
        json_out(200, ['ok' => true]);
    } catch (PDOException $e) {
        json_out(422, ['error' => 'validation', 'message' => 'Table number already exists']);
    }
}

if ($method === 'GET' && $path === '/api/restaurant/menu/manage') {
    $claims = $requireRestaurantStaff();
    $branchId = (int)$claims['branch_id'];
    $st = Db::pdo()->prepare(
        'SELECT * FROM restaurant_menu_items
          WHERE branch_id=? ORDER BY sort_order ASC,name ASC'
    );
    $st->execute([$branchId]);
    $rows = $st->fetchAll();
    foreach ($rows as &$row) $row['price'] = (float)$row['price'];
    json_out(200, ['items' => $rows]);
}

if ($method === 'POST' && $path === '/api/restaurant/menu/manage') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $b = json_body();
    $name = trim((string)($b['name'] ?? ''));
    $price = (float)($b['price'] ?? 0);
    if ($name === '' || $price < 0) json_out(422, ['error' => 'validation', 'message' => 'Name and valid price required']);
    $sortOrder = filter_var($b['sortOrder'] ?? 0, FILTER_VALIDATE_INT);
    if ($sortOrder === false || $sortOrder < 0 || $sortOrder > 2147483647) {
        json_out(422, ['error' => 'validation', 'message' => 'Sort order must be a non-negative whole number']);
    }
    $stmt = Db::pdo()->prepare(
        'INSERT INTO restaurant_menu_items
         (branch_id,name,name_jp,description,price,image_url,category,is_available,sort_order)
         VALUES (?,?,?,?,?,?,?,?,?)'
    );
    $stmt->execute([
        $branchId,$name,trim((string)($b['nameJp'] ?? '')) ?: null,
        trim((string)($b['description'] ?? '')) ?: null,$price,
        trim((string)($b['imageUrl'] ?? '')) ?: null,
        trim((string)($b['category'] ?? '')) ?: null,
        (int)($b['isAvailable'] ?? 1),$sortOrder,
    ]);
    json_out(201, ['id' => (int)Db::pdo()->lastInsertId()]);
}

if ($method === 'PATCH' && preg_match('#^/api/restaurant/menu/manage/([0-9]+)$#', $path, $mm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $b = json_body();
    $name = trim((string)($b['name'] ?? ''));
    $price = (float)($b['price'] ?? -1);
    if ($name === '' || $price < 0) json_out(422, ['error' => 'validation', 'message' => 'Name and valid price required']);
    $sortOrder = null;
    if (array_key_exists('sortOrder', $b)) {
        $sortOrder = filter_var($b['sortOrder'], FILTER_VALIDATE_INT);
        if ($sortOrder === false || $sortOrder < 0 || $sortOrder > 2147483647) {
            json_out(422, ['error' => 'validation', 'message' => 'Sort order must be a non-negative whole number']);
        }
    }
    $stmt = Db::pdo()->prepare(
        'UPDATE restaurant_menu_items SET name=?,name_jp=?,description=?,price=?,
         image_url=?,category=?,is_available=?,sort_order=COALESCE(?,sort_order) WHERE id=? AND branch_id=?'
    );
    $stmt->execute([
        $name,
        trim((string)($b['nameJp'] ?? '')) ?: null,
        trim((string)($b['description'] ?? '')) ?: null,
        $price,
        trim((string)($b['imageUrl'] ?? '')) ?: null,
        trim((string)($b['category'] ?? '')) ?: null,
        (int)($b['isAvailable'] ?? 1),
        $sortOrder,
        (int)$mm[1],
        $branchId,
    ]);
    json_out(200, ['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/restaurant/menu/manage/([0-9]+)$#', $path, $mm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    Db::pdo()->prepare(
        'DELETE FROM restaurant_menu_items WHERE id=? AND branch_id=?'
    )->execute([(int)$mm[1], $branchId]);
    json_out(200, ['ok' => true]);
}

/* ========================= POS HR management ========================= */
if ($method === 'POST' && $path === '/api/pos/admin/hr-documents/upload') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    if (empty($_FILES['file'])) json_out(422, ['error' => 'validation', 'message' => 'No document uploaded']);
    $up = $_FILES['file'];
    if (($up['error'] ?? 1) !== UPLOAD_ERR_OK) json_out(422, ['error' => 'validation', 'message' => 'Document upload error']);
    if (($up['size'] ?? 0) > 5 * 1024 * 1024) json_out(422, ['error' => 'validation', 'message' => 'Maximum document size is 5 MB']);

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($up['tmp_name']) ?: '';
    $extMap = [
        'application/pdf' => 'pdf',
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    $ext = $extMap[$mime] ?? null;
    if ($ext === null) json_out(422, ['error' => 'validation', 'message' => 'Only PDF, JPEG, PNG or WebP documents are allowed']);
    if (str_starts_with($mime, 'image/') && @getimagesize($up['tmp_name']) === false) {
        json_out(422, ['error' => 'validation', 'message' => 'Invalid image document']);
    }

    $dir = Env::path('uploads/hr_documents');
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    $name = 'hr-' . $branchId . '-' . date('Ymd') . '-' . bin2hex(random_bytes(8)) . '.' . $ext;
    if (!move_uploaded_file($up['tmp_name'], $dir . '/' . $name)) {
        json_out(500, ['error' => 'server', 'message' => 'Could not save document']);
    }
    json_out(201, ['file' => $name, 'url' => '/api/pos/admin/hr-documents/' . $name]);
}

if ($method === 'GET' && preg_match('#^/api/pos/admin/hr-documents/([a-zA-Z0-9._-]{1,120})$#', $path, $hm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $name = $hm[1];
    if (!str_starts_with($name, 'hr-' . $branchId . '-')) json_out(404, ['error' => 'not_found']);
    $file = Env::path('uploads/hr_documents') . '/' . $name;
    if (!is_file($file)) json_out(404, ['error' => 'not_found']);
    header('Content-Type: ' . ((new finfo(FILEINFO_MIME_TYPE))->file($file) ?: 'application/octet-stream'));
    header('Content-Length: ' . (string)filesize($file));
    header('Cache-Control: private, max-age=0');
    readfile($file);
    exit;
}

if ($method === 'GET' && $path === '/api/pos/admin/hr-profiles') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $st = Db::pdo()->prepare(
        'SELECT id,employee_code,full_name,japanese_name,nationality,phone,address,
                residence_status,residence_card_expiry,passport_number,passport_expiry,
                employment_type,monthly_salary,pay_day,jaru_card_url,residence_card_url,
                passport_copy_url,created_at,updated_at
           FROM hr_profiles WHERE branch_id=? ORDER BY full_name,employee_code'
    );
    $st->execute([$branchId]);
    json_out(200, ['profiles' => $st->fetchAll()]);
}

if ($method === 'POST' && $path === '/api/pos/admin/hr-profiles') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $b = json_body();
    $name = trim((string)($b['fullName'] ?? ''));
    $japaneseName = trim((string)($b['japaneseName'] ?? ''));
    $nationality = trim((string)($b['nationality'] ?? ''));
    $phone = trim((string)($b['phone'] ?? ''));
    $address = trim((string)($b['address'] ?? ''));
    $residenceStatus = trim((string)($b['residenceStatus'] ?? ''));
    $residenceCardExpiry = trim((string)($b['residenceCardExpiry'] ?? ''));
    $passportNumber = trim((string)($b['passportNumber'] ?? ''));
    $passportExpiry = trim((string)($b['passportExpiry'] ?? ''));
    $employmentType = trim((string)($b['employmentType'] ?? 'full_time'));
    $monthlySalary = trim((string)($b['monthlySalary'] ?? ''));
    $payDay = trim((string)($b['payDay'] ?? ''));
    $allowedResidenceStatuses = [
        'Engineer / Specialist in Humanities / International Services',
        'Highly Skilled Professional',
        'Technical Intern Training',
        'Specified Skilled Worker',
        'Student',
        'Dependent',
        'Permanent Resident',
        'Long-Term Resident',
        'Spouse or Child of Japanese National',
        'Spouse or Child of Permanent Resident',
        'Business Manager',
        'Other',
    ];
    $docUrl = function($value): ?string {
        $url = trim((string)$value);
        if ($url === '') return null;
        if (!preg_match('#^/api/pos/admin/hr-documents/[a-zA-Z0-9._-]{1,120}$#', $url)) {
            json_out(422, ['error' => 'validation', 'message' => 'Invalid document URL']);
        }
        return $url;
    };
    $validDate = function($value, $label): ?string {
        $date = trim((string)$value);
        if ($date === '') return null;
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            json_out(422, ['error' => 'validation', 'message' => $label . ' is invalid']);
        }
        [$year,$month,$day] = array_map('intval', explode('-', $date));
        if (!checkdate($month, $day, $year)) {
            json_out(422, ['error' => 'validation', 'message' => $label . ' is invalid']);
        }
        return $date;
    };

    if ($name === '' || strlen($name) > 120) json_out(422, ['error' => 'validation', 'message' => 'Full name is required (max 120 characters)']);
    if ($residenceStatus !== '' && !in_array($residenceStatus, $allowedResidenceStatuses, true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid residence status']);
    if (!in_array($employmentType, ['full_time','part_time','contract'], true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid employment type']);
    if ($monthlySalary !== '' && (!is_numeric($monthlySalary) || (float)$monthlySalary < 0)) json_out(422, ['error' => 'validation', 'message' => 'Monthly salary is invalid']);
    if ($payDay !== '' && (!ctype_digit($payDay) || (int)$payDay < 1 || (int)$payDay > 31)) json_out(422, ['error' => 'validation', 'message' => 'Pay day must be 1-31']);
    $residenceCardExpiry = $validDate($residenceCardExpiry, 'Residence card expiry');
    $passportExpiry = $validDate($passportExpiry, 'Passport expiry');

    $branchName = trim((string)($claims['branch_name'] ?? ''));
    $words = preg_split('/[\s_-]+/', $branchName, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $prefix = strtoupper(implode('', array_map(fn($word) => substr($word, 0, 1), $words)));
    $prefix = preg_replace('/[^A-Z0-9]/', '', $prefix) ?: 'EMP';
    $prefix = substr($prefix, 0, 8);
    $lockName = 'hr-profile-' . $branchId;
    $pdo = Db::pdo();
    $lock = $pdo->prepare('SELECT GET_LOCK(?, 5)');
    $lock->execute([$lockName]);
    if ((int)$lock->fetchColumn() !== 1) json_out(409, ['error' => 'conflict', 'message' => 'Could not generate Employee ID']);

    $insertId = null;
    $duplicate = false;
    try {
        $max = $pdo->prepare(
            "SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(employee_code, '-', -1) AS UNSIGNED)), 0)
               FROM hr_profiles WHERE branch_id=? AND employee_code LIKE ?"
        );
        $max->execute([$branchId, $prefix . '-%']);
        $code = $prefix . '-' . str_pad((string)((int)$max->fetchColumn() + 1), 3, '0', STR_PAD_LEFT);
        $stmt = Db::pdo()->prepare(
            'INSERT INTO hr_profiles
             (branch_id,employee_code,full_name,japanese_name,nationality,phone,address,
              residence_status,residence_card_expiry,passport_number,passport_expiry,
              employment_type,monthly_salary,pay_day,jaru_card_url,residence_card_url,passport_copy_url)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
        );
        $stmt->execute([
            $branchId,$code,$name,$japaneseName ?: null,$nationality ?: null,$phone ?: null,$address ?: null,
            $residenceStatus ?: null,$residenceCardExpiry,$passportNumber ?: null,$passportExpiry,
            $employmentType,$monthlySalary !== '' ? $monthlySalary : null,$payDay !== '' ? (int)$payDay : null,
            $docUrl($b['jaruCardUrl'] ?? ''),$docUrl($b['residenceCardUrl'] ?? ''),$docUrl($b['passportCopyUrl'] ?? ''),
        ]);
        $insertId = (int)Db::pdo()->lastInsertId();
    } catch (PDOException $e) {
        if ((string)$e->getCode() === '23000') {
            $duplicate = true;
        } else {
            throw $e;
        }
    } finally {
        $release = $pdo->prepare('SELECT RELEASE_LOCK(?)');
        $release->execute([$lockName]);
    }
    if ($duplicate) json_out(422, ['error' => 'validation', 'message' => 'Employee ID already exists']);
    json_out(201, ['id' => $insertId, 'employeeCode' => $code]);
}

if ($method === 'DELETE' && preg_match('#^/api/pos/admin/hr-profiles/([0-9]+)$#', $path, $hm)) {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    Db::pdo()->prepare(
        'DELETE FROM hr_profiles WHERE id=? AND branch_id=?'
    )->execute([(int)$hm[1], $branchId]);
    json_out(200, ['ok' => true]);
}

/* ========================= POS HR attendance ========================= */
if ($method === 'GET' && $path === '/api/pos/admin/hr-attendance') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $date = trim((string)($_GET['date'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        json_out(422, ['error' => 'validation', 'message' => 'Attendance date is invalid']);
    }
    [$year,$month,$day] = array_map('intval', explode('-', $date));
    if (!checkdate($month, $day, $year)) {
        json_out(422, ['error' => 'validation', 'message' => 'Attendance date is invalid']);
    }
    $st = Db::pdo()->prepare(
        'SELECT p.id AS profile_id,p.employee_code,p.full_name,p.monthly_salary,
                a.status,a.in_time,a.out_time,a.notes
           FROM hr_profiles p
           LEFT JOIN hr_attendance a ON a.profile_id=p.id AND a.attendance_date=?
          WHERE p.branch_id=? ORDER BY p.full_name,p.employee_code'
    );
    $st->execute([$date,$branchId]);
    json_out(200, ['rows' => $st->fetchAll()]);
}

if ($method === 'POST' && $path === '/api/pos/admin/hr-attendance') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $b = json_body();
    $profileId = (int)($b['profileId'] ?? 0);
    $date = trim((string)($b['date'] ?? ''));
    $status = trim((string)($b['status'] ?? ''));
    $inTime = trim((string)($b['inTime'] ?? ''));
    $outTime = trim((string)($b['outTime'] ?? ''));
    $notes = trim((string)($b['notes'] ?? ''));

    if ($profileId <= 0) json_out(422, ['error' => 'validation', 'message' => 'Employee profile is required']);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) json_out(422, ['error' => 'validation', 'message' => 'Attendance date is invalid']);
    [$year,$month,$day] = array_map('intval', explode('-', $date));
    if (!checkdate($month, $day, $year)) json_out(422, ['error' => 'validation', 'message' => 'Attendance date is invalid']);
    if (!in_array($status, ['present','absent','leave'], true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid attendance status']);
    if (strlen($notes) > 255) json_out(422, ['error' => 'validation', 'message' => 'Notes are too long']);

    $profile = Db::pdo()->prepare('SELECT id FROM hr_profiles WHERE id=? AND branch_id=?');
    $profile->execute([$profileId,$branchId]);
    if (!$profile->fetchColumn()) json_out(404, ['error' => 'not_found', 'message' => 'Employee profile not found']);

    if ($status === 'present') {
        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $inTime) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $outTime)) {
            json_out(422, ['error' => 'validation', 'message' => 'In time and out time are required']);
        }
        if (strtotime('1970-01-01 ' . $outTime) <= strtotime('1970-01-01 ' . $inTime)) {
            json_out(422, ['error' => 'validation', 'message' => 'Out time must be after in time']);
        }
    } else {
        $inTime = '';
        $outTime = '';
    }

    $stmt = Db::pdo()->prepare(
        'INSERT INTO hr_attendance
         (branch_id,profile_id,attendance_date,status,in_time,out_time,notes)
         VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE status=VALUES(status),in_time=VALUES(in_time),
         out_time=VALUES(out_time),notes=VALUES(notes)'
    );
    $stmt->execute([
        $branchId,$profileId,$date,$status,
        $status === 'present' ? $inTime : null,
        $status === 'present' ? $outTime : null,
        $notes ?: null,
    ]);
    json_out(200, ['ok' => true]);
}

if ($method === 'GET' && $path === '/api/pos/admin/hr-attendance/report') {
    $claims = $requireRestaurantStaff(true);
    $branchId = (int)$claims['branch_id'];
    $month = trim((string)($_GET['month'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}$/', $month)) {
        json_out(422, ['error' => 'validation', 'message' => 'Report month is invalid']);
    }
    [$year,$monthNumber] = array_map('intval', explode('-', $month));
    if ($year < 2000 || $monthNumber < 1 || $monthNumber > 12) {
        json_out(422, ['error' => 'validation', 'message' => 'Report month is invalid']);
    }
    $start = sprintf('%04d-%02d-01', $year, $monthNumber);
    $end = date('Y-m-t', strtotime($start));
    $st = Db::pdo()->prepare(
        'SELECT p.id AS profile_id,p.employee_code,p.full_name,p.monthly_salary,
                COALESCE(SUM(CASE WHEN a.status="present" THEN 1 ELSE 0 END),0) AS present_days,
                COALESCE(SUM(CASE WHEN a.status="absent" THEN 1 ELSE 0 END),0) AS absent_days,
                COALESCE(SUM(CASE WHEN a.status="leave" THEN 1 ELSE 0 END),0) AS leave_days,
                COALESCE(SUM(CASE
                    WHEN a.in_time IS NOT NULL AND a.out_time IS NOT NULL THEN
                        TIMESTAMPDIFF(MINUTE,
                            CONCAT(a.attendance_date," ",a.in_time),
                            CONCAT(a.attendance_date," ",a.out_time))
                    ELSE 0
                END),0) AS total_minutes
           FROM hr_profiles p
           LEFT JOIN hr_attendance a ON a.profile_id=p.id
                AND a.attendance_date BETWEEN ? AND ?
          WHERE p.branch_id=? GROUP BY p.id,p.employee_code,p.full_name,p.monthly_salary
          ORDER BY p.full_name,p.employee_code'
    );
    $st->execute([$start,$end,$branchId]);
    $rows = $st->fetchAll();
    foreach ($rows as &$row) {
        $present = (int)$row['present_days'];
        $absent = (int)$row['absent_days'];
        $leave = (int)$row['leave_days'];
        $recorded = $present + $absent + $leave;
        $monthlySalary = (float)$row['monthly_salary'];
        $row['present_days'] = $present;
        $row['absent_days'] = $absent;
        $row['leave_days'] = $leave;
        $row['total_hours'] = round((int)$row['total_minutes'] / 60, 2);
        $row['monthly_salary'] = $monthlySalary;
        $row['payable_salary'] = $recorded > 0 ? round($monthlySalary * ($present + $leave) / $recorded, 2) : 0;
        unset($row['total_minutes']);
    }
    unset($row);
    json_out(200, ['rows' => $rows]);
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
    $claims = $requirePosAdmin();
    $branchId = (int)$claims['branch_id'];
    $st = Db::pdo()->prepare(
        'SELECT id,staff_code,full_name,role,is_active,created_at,updated_at
           FROM pos_staff WHERE branch_id = ?
           ORDER BY role,staff_code'
    );
    $st->execute([$branchId]);
    $rows = $st->fetchAll();
    json_out(200, ['users' => $rows]);
}

if ($method === 'POST' && $path === '/api/pos/admin/users') {
    $claims = $requirePosAdmin();
    $branchId = (int)$claims['branch_id'];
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
        $stmt = Db::pdo()->prepare(
            'INSERT INTO pos_staff (branch_id,staff_code,full_name,role,password_hash,is_active)
             VALUES (?,?,?,?,?,1)'
        );
        $stmt->execute([$branchId,$code,$name,$role,password_hash($password,PASSWORD_BCRYPT)]);
        json_out(201, ['id' => (int)Db::pdo()->lastInsertId()]);
    } catch (PDOException $e) {
        json_out(422, ['error' => 'validation', 'message' => 'Staff ID already exists']);
    }
}

if ($method === 'PATCH' && preg_match('#^/api/pos/admin/users/([0-9]+)$#', $path, $um)) {
    $claims = $requirePosAdmin();
    $branchId = (int)$claims['branch_id'];
    $b = json_body();
    $allowed = ['cashier','restaurant_staff','manager','admin'];
    $code = strtoupper(trim((string)($b['staffCode'] ?? '')));
    $role = trim((string)($b['role'] ?? ''));
    $name = trim((string)($b['fullName'] ?? ''));
    $password = (string)($b['password'] ?? '');
    $isActive = array_key_exists('isActive', $b) ? (int)(bool)$b['isActive'] : null;
    if ($code !== '' && !preg_match('/^[A-Z0-9_-]{2,32}$/', $code)) json_out(422, ['error' => 'validation', 'message' => 'Staff ID must be 2-32 letters/numbers']);
    if ($role !== '' && !in_array($role, $allowed, true)) json_out(422, ['error' => 'validation', 'message' => 'Invalid role']);
    if ($name !== '' && strlen($name) > 80) json_out(422, ['error' => 'validation', 'message' => 'Name is too long']);
    if ($password !== '' && strlen($password) < 4) json_out(422, ['error' => 'validation', 'message' => 'Password must be at least 4 characters']);

    $fields = [];
    $params = [];
    if ($code !== '') { $fields[] = 'staff_code=?'; $params[] = $code; }
    if ($name !== '') { $fields[] = 'full_name=?'; $params[] = $name; }
    if ($role !== '') { $fields[] = 'role=?'; $params[] = $role; }
    if ($isActive !== null) { $fields[] = 'is_active=?'; $params[] = $isActive; }
    if ($password !== '') { $fields[] = 'password_hash=?'; $params[] = password_hash($password,PASSWORD_BCRYPT); }
    if (!$fields) json_out(422, ['error' => 'validation', 'message' => 'Nothing to update']);
    $params[] = (int)$um[1];
    $params[] = $branchId;
    try {
        Db::pdo()->prepare(
            'UPDATE pos_staff SET ' . implode(',', $fields) . ' WHERE id=? AND branch_id=?'
        )->execute($params);
    } catch (PDOException $e) {
        if ((string)$e->getCode() === '23000') {
            json_out(422, ['error' => 'validation', 'message' => 'Staff ID already exists']);
        }
        throw $e;
    }
    json_out(200, ['ok' => true]);
}

if ($method === 'DELETE' && preg_match('#^/api/pos/admin/users/([0-9]+)$#', $path, $um)) {
    $claims = $requirePosAdmin();
    $branchId = (int)$claims['branch_id'];
    Db::pdo()->prepare(
        'DELETE FROM pos_staff WHERE id=? AND branch_id=?'
    )->execute([(int)$um[1], $branchId]);
    json_out(200, ['ok' => true]);
}

json_out(404, ['error' => 'not_found', 'path' => $path]);
