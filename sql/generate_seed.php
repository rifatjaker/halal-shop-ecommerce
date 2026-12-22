<?php
declare(strict_types=1);
/**
 * Generates sql/seed_products.sql from the frontend mock data export.
 * Usage: php sql/generate_seed.php <products.json> <categories.json>
 * (one-time migration helper — the JSONs came from frontend/src/data/mockData.js)
 */
$productsPath   = $argv[1] ?? 'C:/Users/user/AppData/Local/Temp/seed/products.json';
$categoriesPath = $argv[2] ?? 'C:/Users/user/AppData/Local/Temp/seed/categories.json';

$products   = json_decode(file_get_contents($productsPath), true);
$categories = json_decode(file_get_contents($categoriesPath), true);
if (!is_array($products) || !is_array($categories)) {
    fwrite(STDERR, "bad json\n");
    exit(1);
}

$q = fn(?string $v): string => $v === null ? 'NULL' : '"' . addslashes($v) . '"';

$sql  = "-- ============================================================\n";
$sql .= "-- seed_products.sql — mock products migrated into `products`\n";
$sql .= "-- Generated from frontend/src/data/mockData.js\n";
$sql .= "-- Images already copied to PRIVATE_ROOT/uploads/{products,categories}\n";
$sql .= "-- barcode = '45' + LPAD(id,11,'0')  (JAN-13, 13 digits)\n";
$sql .= "-- Idempotent: re-running replaces the catalog rows.\n";
$sql .= "-- ============================================================\n";
$sql .= "USE halalmart;\n\n";

$sql .= "-- categories (slug already used as mock id)\n";
foreach ($categories as $c) {
    $sql .= sprintf(
        "INSERT INTO product_categories (slug, name) VALUES ('%s', '%s')\n  ON DUPLICATE KEY UPDATE name=VALUES(name);\n",
        addslashes((string)$c['id']),
        addslashes((string)$c['name'])
    );
}

$sql .= "\n-- products\nDELETE FROM products;\n";
$sql .= "ALTER TABLE products AUTO_INCREMENT = 1;\n";
foreach ($products as $p) {
    $sql .= sprintf(
        "INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)\n"
        . "SELECT 1, '%s', %s, %s, id, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s FROM product_categories WHERE branch_id = 1 AND slug = %s;\n",
        addslashes((string)$p['slug']),
        $q($p['name'] ?? null),
        $q($p['jp'] ?? null),
        $q(isset($p['sub']) ? (string)$p['sub'] : null),
        $q(isset($p['brand']) ? (string)$p['brand'] : null),
        $q(isset($p['weight']) ? (string)$p['weight'] : null),
        (int)($p['price'] ?? 0),
        isset($p['oldPrice']) && $p['oldPrice'] ? (int)$p['oldPrice'] : 'NULL',
        $q('/media/products/' . basename((string)($p['image'] ?? ''))),
        (int)($p['stock'] ?? 0),
        (float)($p['rating'] ?? 0),
        !empty($p['isNew']) ? 1 : 0,
        !empty($p['popular']) ? 1 : 0,
        !empty($p['ramadan']) ? 1 : 0,
        $q((string)$p['category'])
    );
}

$sql .= "\n-- JAN-13 style barcode per product (45 + zero-padded id)\n";
$sql .= "UPDATE products SET barcode = CONCAT('45', LPAD(id, 11, '0'));\n";

file_put_contents(__DIR__ . '/seed_products.sql', $sql);
echo 'seed_products.sql written — ', count($products), " products, ", count($categories), " categories\n";
