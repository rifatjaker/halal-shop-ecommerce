<?php
declare(strict_types=1);

/**
 * Halal Mart — backend configuration.
 * ALL credentials & paths come from the private .env file
 * (outside public_html). Nothing secret is hard-coded here.
 */
require_once __DIR__ . '/../lib/Env.php';

$private = Env::privateRoot();

return [
    'app' => [
        'name' => Env::get('APP_NAME', 'Nagoya Cravings'),
        'env'  => Env::get('APP_ENV', 'local'),
        'frontend_url' => rtrim((string)Env::get('FRONTEND_URL', 'https://nagoyacravings.com'), '/'),
    ],
    'mail' => [
        'smtp_host' => Env::get('SMTP_HOST', ''),
        'smtp_port' => (int)(Env::get('SMTP_PORT', '587') ?? 587),
        'smtp_username' => Env::get('SMTP_USERNAME', ''),
        'smtp_password' => Env::get('SMTP_PASSWORD', ''),
        'smtp_encryption' => strtolower((string)Env::get('SMTP_ENCRYPTION', 'tls')),
        'from_email' => Env::get('SMTP_FROM_EMAIL', ''),
        'from_name' => Env::get('SMTP_FROM_NAME', Env::get('APP_NAME', 'Nagoya Cravings')),
    ],
    'db' => [
        'host'    => Env::get('DB_HOST', '127.0.0.1'),
        'port'    => (int)(Env::get('DB_PORT', '3306') ?? 3306),
        'name'    => Env::get('DB_NAME', 'halalmart'),
        'user'    => Env::get('DB_USER', 'halalmart'),
        'pass'    => Env::get('DB_PASS', ''),
        'charset' => 'utf8mb4',
    ],
    'jwt' => [
        'secret' => Env::get('JWT_SECRET', 'dev-only-insecure-secret'),
        'issuer' => Env::get('JWT_ISSUER', 'nagoya-cravings'),
        'ttl'    => (int)(Env::get('JWT_TTL', '43200') ?? 43200),
        'algo'   => 'HS256',
    ],
    'audiences' => [
        'pos'      => 'pos',
        'admin'    => 'admin',
        'customer' => 'customer',
    ],
    // private storage — OUTSIDE public_html
    // uploads/<type>/ subfolders are created on demand (products, categories, …)
    'storage' => [
        'private_root'   => $private,
        'uploads_dir'    => Env::path(Env::get('UPLOADS_DIR', 'uploads')),
        'logs_dir'       => Env::path(Env::get('LOGS_DIR', 'logs')),
        // whitelisted asset types → uploads subfolder + public media URL prefix
        'types' => [
            'products'   => ['dir' => 'uploads/products',   'url' => '/media/products'],
            'categories' => ['dir' => 'uploads/categories', 'url' => '/media/categories'],
            'restaurant' => ['dir' => 'uploads/restaurant', 'url' => '/media/restaurant'],
        ],
    ],
    'cors' => array_filter(array_map('trim', explode(',', (string)Env::get('CORS_ORIGINS', '')))),
];
