<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

function ecommerce_delivery_settings(): array
{
    $settings = Db::pdo()->query(
        'SELECT delivery_fee, free_delivery_threshold
           FROM ecommerce_delivery_settings
          WHERE id = 1'
    )->fetch();
    if (!$settings) {
        error_log('EC delivery settings row is missing');
        json_out(500, ['error' => 'server', 'message' => 'Delivery pricing is not configured']);
    }
    return [
        'deliveryFee' => (int)$settings['delivery_fee'],
        'freeDeliveryThreshold' => (int)$settings['free_delivery_threshold'],
    ];
}

function ecommerce_order_text_length(string $value): int|false
{
    return preg_match_all('/./us', $value);
}

function ecommerce_customer_auth_response(array $customer, array $cfg): array
{
    $profileStmt = Db::pdo()->prepare(
        'SELECT phone, postal_code, address
           FROM ecommerce_customer_profiles
          WHERE customer_id = ?
          LIMIT 1'
    );
    $profileStmt->execute([(int)$customer['id']]);
    $profile = $profileStmt->fetch() ?: [];
    $user = [
        'id' => (int)$customer['id'],
        'name' => $customer['full_name'],
        'email' => $customer['email'],
        'phone' => $profile['phone'] ?? '',
        'postalCode' => $profile['postal_code'] ?? '',
        'address' => $profile['address'] ?? '',
    ];
    return [
        'token' => Jwt::issue([
            'sub' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
        ], $cfg['audiences']['customer']),
        'user' => $user,
        'expiresIn' => $cfg['jwt']['ttl'],
    ];
}

if (
    $method === 'POST' &&
    in_array($path, ['/api/ecommerce/auth/register', '/api/ecommerce/auth/login'], true) &&
    (!isset($cfg['audiences']['customer']) || !is_string($cfg['audiences']['customer']) || $cfg['audiences']['customer'] === '')
) {
    error_log('Customer authentication audience is not configured');
    json_out(500, ['error' => 'server', 'message' => 'Customer authentication is not configured. Please contact support.']);
}

if ($method === 'POST' && $path === '/api/ecommerce/auth/register') {
    $body = json_body();
    $name = trim((string)($body['name'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    $nameLength = ecommerce_order_text_length($name);

    if ($nameLength === false || $nameLength < 1 || $nameLength > 120) {
        json_out(422, ['error' => 'validation', 'message' => 'Name must be 1-120 characters']);
    }
    if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        json_out(422, ['error' => 'validation', 'message' => 'Enter a valid email address']);
    }
    if (strlen($password) < 6 || strlen($password) > 72) {
        json_out(422, ['error' => 'validation', 'message' => 'Password must be 6-72 bytes']);
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    if ($passwordHash === false) {
        error_log('Customer password hashing failed');
        json_out(500, ['error' => 'server', 'message' => 'Could not create your account. Please try again.']);
    }
    try {
        $stmt = Db::pdo()->prepare(
            'INSERT INTO ecommerce_customers (full_name, email, password_hash)
             VALUES (?, ?, ?)'
        );
        $stmt->execute([$name, $email, $passwordHash]);
        $customer = [
            'id' => (int)Db::pdo()->lastInsertId(),
            'full_name' => $name,
            'email' => $email,
        ];
    } catch (PDOException $error) {
        if ((int)($error->errorInfo[1] ?? 0) === 1062) {
            json_out(409, ['error' => 'conflict', 'message' => 'An account with this email already exists']);
        }
        error_log('Customer registration failed: ' . $error->getMessage());
        json_out(500, ['error' => 'server', 'message' => 'Could not create your account. Please try again.']);
    }

    header('Cache-Control: no-store');
    json_out(201, ecommerce_customer_auth_response($customer, $cfg));
}

if ($method === 'POST' && $path === '/api/ecommerce/auth/login') {
    $body = json_body();
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');
    if (
        strlen($email) > 254 ||
        filter_var($email, FILTER_VALIDATE_EMAIL) === false ||
        $password === '' ||
        strlen($password) > 72
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Enter a valid email and password']);
    }

    $stmt = Db::pdo()->prepare(
        'SELECT id, full_name, email, password_hash, is_active
           FROM ecommerce_customers
          WHERE email = ?
          LIMIT 1'
    );
    $stmt->execute([$email]);
    $customer = $stmt->fetch();
    if (!$customer || !password_verify($password, $customer['password_hash']) || !(bool)$customer['is_active']) {
        usleep(150000);
        json_out(401, ['error' => 'auth', 'message' => 'Invalid email or password']);
    }

    header('Cache-Control: no-store');
    json_out(200, ecommerce_customer_auth_response($customer, $cfg));
}

if ($method === 'GET' && $path === '/api/ecommerce/delivery-settings') {
    header('Cache-Control: no-store, no-cache, must-revalidate');
    json_out(200, ['settings' => ecommerce_delivery_settings()]);
}

if ($method === 'POST' && $path === '/api/ecommerce/newsletter-subscriptions') {
    $body = json_body();
    $email = strtolower(trim((string)($body['email'] ?? '')));
    if (
        strlen($email) > 254 ||
        filter_var($email, FILTER_VALIDATE_EMAIL) === false
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Enter a valid email address']);
    }

    try {
        $stmt = Db::pdo()->prepare(
            'INSERT INTO ecommerce_newsletter_subscribers (email)
             VALUES (?)
             ON DUPLICATE KEY UPDATE
               is_active = 1,
               updated_at = CURRENT_TIMESTAMP'
        );
        $stmt->execute([$email]);
    } catch (PDOException $error) {
        error_log('Newsletter subscription failed: ' . $error->getMessage());
        json_out(500, ['error' => 'server', 'message' => 'Could not subscribe right now. Please try again.']);
    }

    json_out(200, ['message' => 'Subscription saved']);
}

if ($method === 'GET' && $path === '/api/ecommerce/orders/track') {
    $trackingToken = $_GET['token'] ?? '';
    if (!is_string($trackingToken) || preg_match('/\A[a-f0-9]{64}\z/i', $trackingToken) !== 1) {
        json_out(404, ['error' => 'not_found', 'message' => 'Order tracking link is invalid']);
    }

    $orderStmt = Db::pdo()->prepare(
        'SELECT order_no, status, payment_method, payment_status, rejection_reason,
                created_at, updated_at, delivered_at
           FROM ecommerce_orders
          WHERE tracking_token_hash = ?
          LIMIT 1'
    );
    $orderStmt->execute([hash('sha256', strtolower($trackingToken))]);
    $order = $orderStmt->fetch();
    if (!$order) {
        json_out(404, ['error' => 'not_found', 'message' => 'Order tracking link is invalid']);
    }

    json_out(200, ['order' => [
        'orderNo' => $order['order_no'],
        'status' => $order['status'],
        'paymentMethod' => $order['payment_method'],
        'paymentStatus' => $order['payment_status'],
        'rejectionReason' => $order['rejection_reason'],
        'createdAt' => $order['created_at'],
        'updatedAt' => $order['updated_at'],
        'deliveredAt' => $order['delivered_at'],
    ]]);
}

if ($method === 'POST' && $path === '/api/ecommerce/orders') {
    $body = json_body();
    $customerName = trim((string)($body['customerName'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $phone = trim((string)($body['phone'] ?? ''));
    $postalCode = trim((string)($body['postalCode'] ?? ''));
    $address = trim((string)($body['address'] ?? ''));
    $paymentMethod = trim((string)($body['paymentMethod'] ?? ''));
    $items = $body['items'] ?? null;

    $customerId = null;
    $token = bearer_token();
    if ($token !== null) {
        if (!isset($cfg['audiences']['customer']) || !is_string($cfg['audiences']['customer']) || $cfg['audiences']['customer'] === '') {
            error_log('Customer checkout audience is not configured');
            json_out(500, ['error' => 'server', 'message' => 'Customer checkout is not configured. Please contact support.']);
        }
        try {
            $claims = Jwt::verify($token, $cfg['audiences']['customer']);
        } catch (RuntimeException $error) {
            json_out(401, ['error' => 'auth', 'message' => 'Invalid or expired customer session']);
        }
        $customerId = (int)($claims['sub'] ?? 0);
        if ($customerId < 1) {
            json_out(401, ['error' => 'auth', 'message' => 'Invalid customer session']);
        }
        $customerStmt = Db::pdo()->prepare(
            'SELECT id
               FROM ecommerce_customers
              WHERE id = ? AND is_active = 1
              LIMIT 1'
        );
        $customerStmt->execute([$customerId]);
        $customer = $customerStmt->fetch();
        if (!$customer) {
            json_out(401, ['error' => 'auth', 'message' => 'Customer account is unavailable']);
        }
    }

    if (
        ecommerce_order_text_length($customerName) < 1 ||
        ecommerce_order_text_length($customerName) > 120 ||
        strlen($email) > 190 ||
        filter_var($email, FILTER_VALIDATE_EMAIL) === false ||
        strlen($phone) < 1 || strlen($phone) > 32 ||
        strlen($postalCode) < 1 || strlen($postalCode) > 20 ||
        ecommerce_order_text_length($address) < 1 ||
        ecommerce_order_text_length($address) > 500
    ) {
        json_out(422, ['error' => 'validation', 'message' => 'Enter valid name, email, phone, postal code, and address']);
    }
    if (!in_array($paymentMethod, ['cod', 'paypay'], true)) {
        json_out(422, ['error' => 'validation', 'message' => 'Choose Cash on Delivery or PayPay']);
    }
    if (!is_array($items) || count($items) < 1 || count($items) > 100) {
        json_out(422, ['error' => 'validation', 'message' => 'Add between 1 and 100 product types']);
    }

    $quantitiesByRequestedId = [];
    foreach ($items as $item) {
        if (!is_array($item)) {
            json_out(422, ['error' => 'validation', 'message' => 'Invalid order item']);
        }
        $productId = filter_var($item['productId'] ?? null, FILTER_VALIDATE_INT);
        $quantity = filter_var($item['qty'] ?? null, FILTER_VALIDATE_INT);
        if ($productId === false || $productId < 1 || $quantity === false || $quantity < 1 || $quantity > 99) {
            json_out(422, ['error' => 'validation', 'message' => 'Each item needs a valid product and quantity']);
        }
        $quantitiesByRequestedId[$productId] = ($quantitiesByRequestedId[$productId] ?? 0) + $quantity;
        if ($quantitiesByRequestedId[$productId] > 99) {
            json_out(422, ['error' => 'validation', 'message' => 'Quantity cannot exceed 99 per product']);
        }
    }

    $pdo = Db::pdo();
    $now = new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo'));
    $timestamp = $now->format('Y-m-d H:i:s');
    $pdo->beginTransaction();
    try {
        $settings = $pdo->query(
            'SELECT delivery_fee, free_delivery_threshold
               FROM ecommerce_delivery_settings
              WHERE id = 1
              FOR UPDATE'
        )->fetch();
        if (!$settings) {
            throw new RuntimeException('EC delivery settings row is missing');
        }
        $requestedPlaceholders = implode(',', array_fill(0, count($quantitiesByRequestedId), '?'));
        $requestedProductStmt = $pdo->prepare(
            "SELECT id, slug
               FROM products
              WHERE id IN ($requestedPlaceholders)"
        );
        $requestedProductStmt->execute(array_keys($quantitiesByRequestedId));
        $requestedSlugsById = [];
        foreach ($requestedProductStmt->fetchAll() as $product) {
            $requestedSlugsById[(int)$product['id']] = $product['slug'];
        }
        if (count($requestedSlugsById) !== count($quantitiesByRequestedId)) {
            $pdo->rollBack();
            json_out(409, ['error' => 'unavailable', 'message' => 'A product is no longer available. Refresh your bag and try again.']);
        }

        $quantitiesBySlug = [];
        foreach ($quantitiesByRequestedId as $requestedId => $quantity) {
            $slug = $requestedSlugsById[$requestedId];
            $quantitiesBySlug[$slug] = ($quantitiesBySlug[$slug] ?? 0) + $quantity;
            if ($quantitiesBySlug[$slug] > 99) {
                $pdo->rollBack();
                json_out(422, ['error' => 'validation', 'message' => 'Quantity cannot exceed 99 per product']);
            }
        }
        $mainBranch = $pdo->query(
            'SELECT id
               FROM branches
              WHERE is_main = 1 AND is_active = 1
              FOR UPDATE'
        )->fetch();
        if (!$mainBranch) {
            throw new RuntimeException('No active main branch is configured for online orders');
        }
        $mainBranchId = (int)$mainBranch['id'];
        $slugs = array_keys($quantitiesBySlug);
        $slugPlaceholders = implode(',', array_fill(0, count($slugs), '?'));
        $productStmt = $pdo->prepare(
            "SELECT id, slug, name, price, stock
               FROM products
              WHERE branch_id = ? AND is_active = 1 AND slug IN ($slugPlaceholders)
              ORDER BY id
              FOR UPDATE"
        );
        $productStmt->execute([$mainBranchId, ...$slugs]);
        $productsBySlug = [];
        foreach ($productStmt->fetchAll() as $product) {
            $productsBySlug[$product['slug']] = $product;
        }
        if (count($productsBySlug) !== count($quantitiesBySlug)) {
            $pdo->rollBack();
            json_out(409, ['error' => 'unavailable', 'message' => 'A product is not available from the main branch. Refresh your bag and try again.']);
        }

        $subtotal = 0;
        $orderItems = [];
        foreach ($quantitiesBySlug as $slug => $quantity) {
            $product = $productsBySlug[$slug];
            if ((int)$product['stock'] < $quantity) {
                $pdo->rollBack();
                json_out(409, [
                    'error' => 'unavailable',
                    'message' => $product['name'] . ' has only ' . max(0, (int)$product['stock']) . ' available from the main branch',
                ]);
            }
            $unitPrice = (int)$product['price'];
            $lineTotal = $unitPrice * $quantity;
            $subtotal += $lineTotal;
            if ($subtotal > 100000000) {
                $pdo->rollBack();
                json_out(422, ['error' => 'validation', 'message' => 'Order total is too large']);
            }
            $orderItems[] = [
                'productId' => (int)$product['id'],
                'name' => $product['name'],
                'qty' => $quantity,
                'unitPrice' => $unitPrice,
                'lineTotal' => $lineTotal,
            ];
        }

        $deductStock = $pdo->prepare(
            'UPDATE products
                SET stock = stock - ?
              WHERE id = ? AND branch_id = ? AND is_active = 1 AND stock >= ?'
        );
        foreach ($orderItems as $item) {
            $deductStock->execute([
                $item['qty'], $item['productId'], $mainBranchId, $item['qty'],
            ]);
            if ($deductStock->rowCount() !== 1) {
                throw new RuntimeException('Main branch stock changed while reserving an online order');
            }
        }

        $deliveryFee = $subtotal >= (int)$settings['free_delivery_threshold']
            ? 0
            : (int)$settings['delivery_fee'];
        $total = $subtotal + $deliveryFee;
        $orderNo = 'NC-' . $now->format('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
        $trackingToken = bin2hex(random_bytes(32));
        $trackingTokenHash = hash('sha256', $trackingToken);
        $orderStmt = $pdo->prepare(
            'INSERT INTO ecommerce_orders
                (order_no, customer_name, email, phone, postal_code, address,
                 payment_method, payment_status, status, stock_deducted, tracking_token_hash,
                 subtotal, delivery_fee, total,
                 created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, "pending", "pending", 1, ?, ?, ?, ?, ?, ?)'
        );
        $orderStmt->execute([
            $orderNo, $customerName, $email, $phone, $postalCode, $address,
            $paymentMethod, $trackingTokenHash, $subtotal, $deliveryFee, $total, $timestamp, $timestamp,
        ]);
        $orderId = (int)$pdo->lastInsertId();
        $itemStmt = $pdo->prepare(
            'INSERT INTO ecommerce_order_items
                (order_id, product_id, product_name, qty, unit_price, line_total)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        foreach ($orderItems as $item) {
            $itemStmt->execute([
                $orderId, $item['productId'], $item['name'], $item['qty'],
                $item['unitPrice'], $item['lineTotal'],
            ]);
        }
        if ($customerId !== null) {
            $profileStmt = $pdo->prepare(
                'INSERT INTO ecommerce_customer_profiles
                    (customer_id, phone, postal_code, address, updated_at)
                 VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    phone = ?, postal_code = ?, address = ?, updated_at = ?'
            );
            $profileStmt->execute([
                $customerId, $phone, $postalCode, $address, $timestamp,
                $phone, $postalCode, $address, $timestamp,
            ]);
        }
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('EC order creation failed: ' . $error->getMessage());
        json_out(500, ['error' => 'server', 'message' => 'Could not place your order. Please try again.']);
    }

    $order = [
        'orderNo' => $orderNo,
        'customerName' => $customerName,
        'email' => $email,
        'phone' => $phone,
        'postalCode' => $postalCode,
        'address' => $address,
        'subtotal' => $subtotal,
        'deliveryFee' => $deliveryFee,
        'total' => $total,
        'paymentMethod' => $paymentMethod,
        'paymentStatus' => 'pending',
        'status' => 'pending',
        'itemCount' => array_sum($quantitiesBySlug),
        'items' => $orderItems,
        'createdAt' => $timestamp,
        'trackingUrl' => $cfg['app']['frontend_url'] . '/order-tracking/' . $trackingToken,
        'appName' => $cfg['app']['name'],
    ];
    $emailSent = OrderEmail::sendConfirmation($order, $cfg['mail']);

    json_out(201, ['order' => [
        'orderNo' => $orderNo,
        'customerName' => $customerName,
        'email' => $email,
        'phone' => $phone,
        'postalCode' => $postalCode,
        'address' => $address,
        'subtotal' => $subtotal,
        'deliveryFee' => $deliveryFee,
        'total' => $total,
        'paymentMethod' => $paymentMethod,
        'paymentStatus' => 'pending',
        'status' => 'pending',
        'itemCount' => array_sum($quantitiesBySlug),
        'items' => $orderItems,
        'createdAt' => $timestamp,
        'trackingUrl' => $order['trackingUrl'],
        'emailSent' => $emailSent,
    ]]);
}

if ($method === 'GET' && $path === '/api/ecommerce/social-links') {
    $links = Db::pdo()->query(
        'SELECT id, label, icon, url, sort_order
           FROM ecommerce_social_links
          ORDER BY sort_order, id'
    )->fetchAll();

    foreach ($links as &$link) {
        $link = [
            'id' => (int)$link['id'],
            'label' => $link['label'],
            'icon' => $link['icon'],
            'url' => $link['url'],
            'sortOrder' => (int)$link['sort_order'],
        ];
    }
    unset($link);

    header('Cache-Control: no-store, no-cache, must-revalidate');
    json_out(200, ['links' => $links]);
}

if ($method === 'GET' && $path === '/api/ecommerce/customer-care-settings') {
    $settings = Db::pdo()->query(
        'SELECT halal_certificate_url, contact_phone, whatsapp_url
           FROM ecommerce_customer_care_settings
          WHERE id = 1'
    )->fetch();
    if (!$settings) {
        error_log('Customer Care settings row is missing');
        json_out(500, ['error' => 'server', 'message' => 'Customer Care links are not configured']);
    }

    header('Cache-Control: no-store, no-cache, must-revalidate');
    json_out(200, ['settings' => [
        'halalCertificateUrl' => $settings['halal_certificate_url'],
        'contactPhone' => $settings['contact_phone'],
        'whatsappUrl' => $settings['whatsapp_url'],
    ]]);
}

if ($method === 'GET' && $path === '/api/catalog') {
    $pdo = Db::pdo();
    $mainBranch = $pdo->query(
        'SELECT id FROM branches WHERE is_active = 1 AND is_main = 1'
    )->fetch();
    if (!$mainBranch) {
        error_log('Online catalog requested without an active main branch');
        json_out(503, ['error' => 'configuration', 'message' => 'Online ordering is not configured']);
    }
    $branches = $pdo->query(
        'SELECT id, branch_code, name, address, phone
           FROM branches
          WHERE is_active = 1
          ORDER BY id'
    )->fetchAll();
    foreach ($branches as &$branch) {
        $branch = [
            'id' => (int)$branch['id'],
            'code' => $branch['branch_code'],
            'name' => $branch['name'],
            'address' => $branch['address'] ?? '',
            'phone' => $branch['phone'] ?? '',
        ];
    }
    unset($branch);

    $categoryQuery = $pdo->prepare(
        'SELECT c.slug, c.name, c.emoji, c.branch_id, c.id
           FROM product_categories c
           JOIN branches b ON b.id = c.branch_id
          WHERE b.is_active = 1 AND b.is_main = 1
          ORDER BY c.branch_id, c.id'
    );
    $categoryQuery->execute();
    $categoryRows = $categoryQuery->fetchAll();
    $categoriesBySlug = [];
    foreach ($categoryRows as $category) {
        if (!isset($categoriesBySlug[$category['slug']])) {
            $categoriesBySlug[$category['slug']] = [
                'slug' => $category['slug'],
                'name' => $category['name'],
                'emoji' => $category['emoji'] ?? '',
            ];
        }
    }
    $categories = array_values($categoriesBySlug);

    $productQuery = $pdo->prepare(
        'SELECT p.id, p.branch_id, p.slug, p.name, p.name_jp, p.price, p.old_price, p.image,
                p.stock, p.rating, p.is_new, p.is_popular, p.is_ramadan, p.is_mini_slider,
                p.sub_category, p.brand, p.weight, c.slug AS category,
                c.emoji AS category_emoji, b.name AS branch_name,
                b.address AS branch_address, b.phone AS branch_phone
           FROM products p
           JOIN branches b ON b.id = p.branch_id AND b.is_active = 1 AND b.is_main = 1
      LEFT JOIN product_categories c
             ON c.id = p.category_id AND c.branch_id = p.branch_id
          WHERE p.is_active = 1
          ORDER BY p.slug, p.price, p.id'
    );
    $productQuery->execute();
    $products = $productQuery->fetchAll();
    $productsBySlug = [];
    foreach ($products as $row) {
        $slug = $row['slug'];
        $branchStock = max(0, (int)$row['stock']);

        if (!isset($productsBySlug[$slug])) {
            $productsBySlug[$slug] = [
                'id' => (int)$row['id'],
                'slug' => $slug,
                'name' => $row['name'],
                'jp' => $row['name_jp'] ?? '',
                'price' => (int)$row['price'],
                'oldPrice' => $row['old_price'] === null ? null : (int)$row['old_price'],
                'category' => $row['category'] ?? '',
                'sub' => $row['sub_category'] ?? '',
                'brand' => $row['brand'] ?? '',
                'weight' => $row['weight'] ?? '',
                'emoji' => $row['category_emoji'] ?? '🛍️',
                'rating' => (float)$row['rating'],
                'reviews' => 0,
                'isNew' => (bool)$row['is_new'],
                'ramadan' => (bool)$row['is_ramadan'],
                'miniSlider' => (bool)$row['is_mini_slider'],
                'stock' => 0,
                'popular' => (bool)$row['is_popular'],
                'image' => $row['image'],
                'description' => '',
                'branches' => [],
            ];
        } else {
            $productsBySlug[$slug]['isNew'] = $productsBySlug[$slug]['isNew'] || (bool)$row['is_new'];
            $productsBySlug[$slug]['popular'] = $productsBySlug[$slug]['popular'] || (bool)$row['is_popular'];
            $productsBySlug[$slug]['ramadan'] = $productsBySlug[$slug]['ramadan'] || (bool)$row['is_ramadan'];
            $productsBySlug[$slug]['miniSlider'] = $productsBySlug[$slug]['miniSlider'] || (bool)$row['is_mini_slider'];
        }

        $productsBySlug[$slug]['stock'] += $branchStock;
        $productsBySlug[$slug]['branches'][] = [
            'branchId' => (int)$row['branch_id'],
            'productId' => (int)$row['id'],
            'name' => $row['branch_name'],
            'address' => $row['branch_address'] ?? '',
            'phone' => $row['branch_phone'] ?? '',
            'price' => (int)$row['price'],
            'stock' => $branchStock,
        ];
    }
    $products = array_values($productsBySlug);
    usort($products, static function (array $a, array $b): int {
        return ($b['popular'] <=> $a['popular']) ?: ($a['id'] <=> $b['id']);
    });

    header('Cache-Control: no-store, no-cache, must-revalidate');
    json_out(200, [
        'products' => $products,
        'categories' => $categories,
        'branches' => $branches,
        'count' => count($products),
    ]);
}

json_out(404, ['error' => 'not_found']);
