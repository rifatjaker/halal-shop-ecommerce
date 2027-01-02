-- ============================================================
-- seed_products.sql — mock products and Nagoya Cravings price-list products
-- Generated from frontend/src/data/mockData.js and the Nagoya Cravings Price Database PDF.
-- Images already copied to PRIVATE_ROOT/uploads/{products,categories}
-- Existing databases must run migration_product_tax_fields.sql first.
-- barcode = '45' + LPAD(id,11,'0')  (JAN-13, 13 digits)
-- Idempotent: re-running replaces the catalog rows.
-- ============================================================
USE a2techno_nagoya_cravings;

-- categories (slug already used as mock id)
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'most-popular', 'Most Popular')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'ramadan-special', 'Ramadan Special')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'meat-fish', 'Meat & Fish')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'masala-spice', 'Masala & Spice')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'fruits-vegetables', 'Fruits & Vegetables')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'cooking', 'Cooking')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'drinks-beverages', 'Drinks & Beverages')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'snacks-sweets', 'Snacks & Sweets')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (branch_id, slug, name) VALUES (1, 'beans-dry-fruits', 'Beans & Dry Fruits')
  ON DUPLICATE KEY UPDATE name=VALUES(name);

-- products
DELETE FROM products;
ALTER TABLE products AUTO_INCREMENT = 1;
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'lal-shak-250gm', "Lal Shak 250gm", "ラル・シャク", id, "Fresh Vegetables", "Imported", "250g", 390, NULL, "/media/products/lal-shak-250gm.webp", 74, 4.5, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "fruits-vegetables";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'cosy-wafer-rools-strawberry-flavor-117g', "Cosy Wafer Rools Strawberry Flavor", "ウエハースロール ストロベリー味", id, "Biscuits & Cookies", "Cosy", "117g", 270, NULL, "/media/products/cosy-wafer-rools-strawberry-flavor-117g.webp", 95, 4.8, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'cosy-wafer-rools-salted-mango-flavor-117g', "Cosy Wafer Rools Salted Mango Flavor", "ウエハースロール 塩マンゴー味", id, "Biscuits & Cookies", "Cosy", "117g", 270, NULL, "/media/products/cosy-wafer-rools-salted-mango-flavor-117g.webp", 87, 4.9, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'tipo-durian-cream-egg-cookies-220g', "Tipo Durian Cream & Egg Cookies", "ドリアンクリーム＆卵クッキー", id, "Biscuits & Cookies", "Tipo", "220g", 498, NULL, "/media/products/tipo-durian-cream-egg-cookies-220g.webp", 55, 4.7, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'tipo-cream-egg-cookies-220g', "Tipo Cream Egg Cookies", "クリームエッグ・クッキー", id, "Biscuits & Cookies", "Tipo", "220g", 450, 500, "/media/products/tipo-cream-egg-cookies-220g.webp", 21, 4.3, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'milky-shorties-biscuits-325g-maliban', "Milky Shorties Biscuits 325g", "ミルキー・ショーティーズ・ビスケット", id, "Biscuits & Cookies", "Maliban", "325g", 380, NULL, "/media/products/milky-shorties-biscuits-325g-maliban.webp", 6, 4, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'nice-coconut-biscuits-200g-maliban', "Nice Coconut Biscuits 200g", "ココナッツビスケット", id, "Biscuits & Cookies", "Maliban", "200g", 250, NULL, "/media/products/nice-coconut-biscuits-200g-maliban.webp", 20, 4, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'jelabi-zoolbia-650g', "Jelabi /Zoolbia Big packet", "ズールビア 大袋", id, "Chocolate & Sweets", "Imported", "650g", 1390, NULL, "/media/products/jelabi-zoolbia-650g.webp", 54, 4.3, 1, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'couscous-500g', "Couscous", "クスクス", id, "Rice & Grains", "Imported", "500g", 450, NULL, "/media/products/couscous-500g.webp", 86, 4.7, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-leg-whole-big-size-2kg', "Chicken Leg Whole Big Size", "鶏の骨付きもも肉（ホール）", id, "Halal Chicken", "Imported", "2kg", 1480, NULL, "/media/products/chicken-leg-whole-big-size-2kg.webp", 95, 4.9, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'bumbu-nasi-kuning-turmeric-rice-seasoning-60g', "Bumbu Nasi Kuning Turmeric Rice Seasoning", "ブンブ ナシ クニン ターメリック ライス シーズニング", id, "Whole Spices", "Imported", "60g", 250, NULL, "/media/products/bumbu-nasi-kuning-turmeric-rice-seasoning-60g.webp", 75, 4.8, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "masala-spice";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'uht-coconut-milk-200ml', "UHT Coconut Milk", "ココナッツミルク", id, "Juice & Milk", "Imported", "200ml", 350, NULL, "/media/products/uht-coconut-milk-200ml.webp", 39, 4.5, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-cream-200ml-kara', "Coconut Cream 200ml (Kara)", "ココナッツクリーム", id, "Juice & Milk", "Kara", "200ml", 350, NULL, "/media/products/coconut-cream-200ml-kara.webp", 11, 4.2, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'uht-coconut-milk-400ml', "UHT Coconut Milk", "ココナッツミルク", id, "Juice & Milk", "Imported", "400ml", 420, 470, "/media/products/uht-coconut-milk-400ml.webp", 8, 4, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-milk-400ml-kara', "Coconut Milk 400ml (Kara)", "ココナッツミルク", id, "Juice & Milk", "Kara", "400ml", 450, NULL, "/media/products/coconut-milk-400ml-kara.webp", 34, 4.1, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'fresh-deshi-magur-fish-500g-30g-bangladeshi', "Fresh Deshi Magur Fish 500g (±30g) Bangladeshi", "マグロ", id, "Fish & Seafood", "Imported", "500g", 1075, NULL, "/media/products/fresh-deshi-magur-fish-500g-30g-bangladeshi.webp", 70, 4.5, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'polos-in-brine-600g-pure-curry', "Polos in Brine 600g (Pure Curry)", "塩水漬けのポロス", id, "Canned & Jarred", "Pure Curry", "600g", 650, NULL, "/media/products/polos-in-brine-600g-pure-curry.webp", 94, 4.8, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'fresh-big-baim-fish-500g-30g', "Fresh Big Baim Fish 500g (±30g)", "バイム・フィッシュ", id, "Fish & Seafood", "Imported", "500g", 1350, NULL, "/media/products/fresh-big-baim-fish-500g-30g.webp", 89, 4.9, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-masala-50g-national', "Chicken Masala 50g", "チキンマサラ", id, "Spice Mix", "National", "50g", 250, NULL, "/media/products/chicken-masala-50g-national.webp", 60, 4.7, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "masala-spice";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'pure-honey-250g-hemani', "Pure Honey 250g (Hemani)", "純粋蜂蜜", id, "Sauces & Paste", "Hemani", "250g", 650, 730, "/media/products/pure-honey-250g-hemani.webp", 24, 4.3, 1, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-crispy-skin-salted-egg-flavour-60g', "Chicken Crispy Skin (Salted Egg Flavour)", "鶏皮クリスピー（塩卵味）", id, "Chips & Noodles", "Imported", "60g", 250, NULL, "/media/products/chicken-crispy-skin-salted-egg-flavour-60g.webp", 6, 4.1, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-crispy-skin-gosht-pepper-flavour-60g', "Chicken Crispy Skin (Gosht Pepper Flavour)", "鶏のパリパリ皮", id, "Chips & Noodles", "Imported", "60g", 250, NULL, "/media/products/chicken-crispy-skin-gosht-pepper-flavour-60g.webp", 17, 4, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'crab-chips-200g-sa-giang', "Crab Chips 200g (SA Giang)", "カニチップス", id, "Chips & Noodles", "SA Giang", "200g", 298, NULL, "/media/products/crab-chips-200g-sa-giang.webp", 50, 4.3, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'shrimp-chips-200g-sa-giang', "Shrimp Chips 200g (SA Giang)", "えびせんべい", id, "Chips & Noodles", "SA Giang", "200g", 280, NULL, "/media/products/shrimp-chips-200g-sa-giang.webp", 83, 4.6, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-fine-200g-campo-belo', "Coconut Fine 200g (Campo Belo)", "ココナッツ・ファイン", id, "Flour & Baking", "Campo Belo", "200g", 470, NULL, "/media/products/coconut-fine-200g-campo-belo.webp", 95, 4.9, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-long-slice-200g-campo-belo', "Coconut Long slice 200g (Campo Belo)", "ココナッツの細切り", id, "Flour & Baking", "Campo Belo", "200g", 498, NULL, "/media/products/coconut-long-slice-200g-campo-belo.webp", 78, 4.8, 1, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chilli-flakes-85g-thar-lon-thu', "Chilli Flakes 85g (Thar Lon Thu)", "唐辛子フレーク", id, "Whole Spices", "Thar Lon Thu", "85g", 270, NULL, "/media/products/chilli-flakes-85g-thar-lon-thu.webp", 43, 4.5, 1, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "masala-spice";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'kapale-api-special-mix-230g-10-sachet', "Kapal Api Special Mix 230g (10 Sachet)", "スペシャルミックス", id, "Tea & Coffee", "Kapal Api", "230g", 648, 730, "/media/products/kapale-api-special-mix-230g-10-sachet.webp", 13, 4.2, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'frozen-jackfruit-250g', "Frozen Jackfruit", "冷凍ジャックフルーツ", id, "Frozen & Canned", "Imported", "250g", 450, 500, "/media/products/frozen-jackfruit-250g.webp", 7, 4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "fruits-vegetables";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'ibadah-special-coconut-pie-16pcs', "IBADAH SPECIAL COCONUT PIE (16pcs) Large Pack", "特製ココナッツパイ", id, "Chocolate & Sweets", "IBADAH", "", 1420, NULL, "/media/products/ibadah-special-coconut-pie-16pcs.webp", 29, 4.1, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'fresh-puti-fish-1kg', "Fresh Puti Fish", "プティ・フィッシュ", id, "Fish & Seafood", "Imported", "1kg", 2000, NULL, "/media/products/fresh-puti-fish-1kg.webp", 66, 4.4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'fresh-puti-fish-500g', "Fresh Puti Fish", "プティ・フィッシュ", id, "Fish & Seafood", "Imported", "500g", 1050, NULL, "/media/products/fresh-puti-fish-500g.webp", 92, 4.8, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'treat-milk-chocolate-bar-55g4pcs', "Treat Milk Chocolate Bar 55g*4pcs", "ミルクチョコレートバー", id, "Chocolate & Sweets", "Treat", "55g", 450, NULL, "/media/products/treat-milk-chocolate-bar-55g4pcs.webp", 91, 4.9, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-flavored-cream-biscuits-90g', "Coconut Flavored Cream Biscuits", "ココナッツ風味のクリームビスケット", id, "Biscuits & Cookies", "Imported", "90g", 150, NULL, "/media/products/coconut-flavored-cream-biscuits-90g.webp", 64, 4.7, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chocolate-flavored-cream-biscuits-90g', "Chocolate Flavored Cream Biscuits", "チョコレート風味のクリームビスケット", id, "Biscuits & Cookies", "Imported", "90g", 150, NULL, "/media/products/chocolate-flavored-cream-biscuits-90g.webp", 28, 4.4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'strawberry-flavored-cream-biscuits-pran-90g', "Strawberry Flavored Cream Biscuits", "ストロベリー風味のクリームビスケット", id, "Biscuits & Cookies", "Pran", "90g", 150, NULL, "/media/products/strawberry-flavored-cream-biscuits-pran-90g.webp", 7, 4.1, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'vanilla-flavored-cream-biscuits-90g', "Vanilla Flavored Cream Biscuits", "バニラ風味のクリームビスケット", id, "Biscuits & Cookies", "Imported", "90g", 150, NULL, "/media/products/vanilla-flavored-cream-biscuits-90g.webp", 14, 4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'coconut-pie-5pcs', "IBADAH SPECIAL COCONUT PIE (5pcs) Small", "特製ココナッツパイ", id, "Chocolate & Sweets", "Imported", "", 495, NULL, "/media/products/coconut-pie-5pcs.webp", 45, 4.2, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'abc-mi-hot-gulai-chicken-flavor-cup-noodles-60g', "ABC MI Hot Gulai Chicken Flavor Cup Noodles", "チキン味のカップ麺", id, "Chips & Noodles", "ABC", "60g", 240, NULL, "/media/products/abc-mi-hot-gulai-chicken-flavor-cup-noodles-60g.webp", 80, 4.6, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'abc-mi-cup-beef-flavor-noodles-60g', "ABC MI Cup BEEF Flavor Noodles", "カップ麺（ビーフ味）", id, "Chips & Noodles", "ABC", "60g", 240, NULL, "/media/products/abc-mi-cup-beef-flavor-noodles-60g.webp", 95, 4.9, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'java-latte-25-sachets-500g', "Java Latte 25 Sachets", "ジャバ・ラテ", id, "Tea & Coffee", "Imported", "500g", 1550, NULL, "/media/products/java-latte-25-sachets-500g.webp", 82, 4.9, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "drinks-beverages";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'fresh-bangladeshi-koral-fish-500g', "Fresh Bangladeshi Koral Fish cut", "サンゴの魚", id, "Fish & Seafood", "Imported", "500g", 1350, NULL, "/media/products/fresh-bangladeshi-koral-fish-500g.webp", 48, 4.6, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'kochu-shak-1kg', "Fresh Kochu Shak", "フレッシュ・コチュ・シャク", id, "Fresh Vegetables", "Imported", "1kg", 1200, 1340, "/media/products/kochu-shak-1kg.webp", 16, 4.2, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "fruits-vegetables";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'ibadah-special-pound-cake-500g-large-size', "IBADAH Special Pound Cake 500g (Large Size)", "パウンドケーキ", id, "Chocolate & Sweets", "IBADAH", "500g", 980, 1100, "/media/products/ibadah-special-pound-cake-500g-large-size.webp", 6, 4, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'pound-cake-300g', "IBADAH Special Pound Cake", "パウンドケーキ", id, "Chocolate & Sweets", "Imported", "300g", 595, NULL, "/media/products/pound-cake-300g.webp", 25, 4.1, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'ibadah-coconut-rochers-180g', "IBADAH Coconut Rochers", "ココナッツ ロシエ", id, "Chocolate & Sweets", "IBADAH", "180g", 595, NULL, "/media/products/ibadah-coconut-rochers-180g.webp", 61, 4.4, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'ibadah-coconut-rochers-340g-big-packet', "IBADAH Coconut Rochers 340g Big packet", "ココナッツ ロシエ", id, "Chocolate & Sweets", "IBADAH", "340g", 995, NULL, "/media/products/ibadah-coconut-rochers-340g-big-packet.webp", 90, 4.7, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'nimco-mix-200g-united-king', "Nimco Mix 200g (United King)", "ニムコ・ミックス", id, "Chips & Noodles", "United King", "200g", 250, NULL, "/media/products/nimco-mix-200g-united-king.webp", 93, 4.9, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'badshahi-mix-200g-united-king', "Badshahi Mix 200g (United King)", "バドシャーヒ・ミックス", id, "Chips & Noodles", "United King", "200g", 250, NULL, "/media/products/badshahi-mix-200g-united-king.webp", 68, 4.8, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'khat-mitha-200g-united-king', "Khat Mitha 200g (United King)", "カト・ミタ", id, "Chips & Noodles", "United King", "200g", 250, NULL, "/media/products/khat-mitha-200g-united-king.webp", 32, 4.4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'dal-moth-classic-160g-united-king', "Dal Moth Classic 160g (United King)", "ダル・モス・クラシック", id, "Chips & Noodles", "United King", "160g", 250, NULL, "/media/products/dal-moth-classic-160g-united-king.webp", 8, 4.1, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'puro-special-dry-cake-300g', "Puro Special dry cake", "パサパサしたケーキ", id, "Chocolate & Sweets", "Puro", "300g", 498, 560, "/media/products/puro-special-dry-cake-300g.webp", 11, 4, 0, 0, 1 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-popcorn-turkey-700g', "Chicken Popcorn Turkey", "チキンポップコーン・ターキー", id, "Frozen Snacks", "Imported", "700g", 850, NULL, "/media/products/chicken-popcorn-turkey-700g.webp", 40, 4.2, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chicken-shawarma-200g-lezitta', "Chicken Shawarma 200g", "チキン・シャワルマ", id, "Frozen Snacks", "Lezitta", "200g", 350, NULL, "/media/products/chicken-shawarma-200g-lezitta.webp", 76, 4.6, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "meat-fish";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'yaprak-sarmastuffed-vine-leaves-400g-burcu', "Yaprak Sarma/Stuffed Vine Leaves 400g", "ブドウの葉の詰め物", id, "Canned & Jarred", "Burcu", "400g", 450, NULL, "/media/products/yaprak-sarmastuffed-vine-leaves-400g-burcu.webp", 95, 4.8, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'chin-su-chilli-sauce-250g', "Chin-Su Chilli Sauce", "チリソース", id, "Sauces & Paste", "Chin-Su", "250g", 320, NULL, "/media/products/chin-su-chilli-sauce-250g.webp", 85, 4.9, 0, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'thai-jasmine-rice-5kg', "Thai Jasmine Rice", "タイ産ジャスミンライス", id, "Rice & Grains", "Imported", "5kg", 3590, NULL, "/media/products/thai-jasmine-rice-5kg.webp", 52, 4.6, 0, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'yadanar-toe-emata-rice-5kg', "Yadanar Toe Emata Rice", "ヤダナー・トー・エマタ米", id, "Rice & Grains", "Imported", "5kg", 3250, 3640, "/media/products/yadanar-toe-emata-rice-5kg.webp", 19, 4.3, 0, 1, 0 FROM product_categories WHERE branch_id = 1 AND slug = "cooking";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'haleem-masala-ahmed-100g', "Haleem Masala (Ahmed)", "ハリーム・マサラ", id, "Spice Mix", "Ahmed", "100g", 250, NULL, "/media/products/haleem-masala-ahmed-100g.webp", 6, 4, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "masala-spice";
INSERT INTO products (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT 1, 'cassava-chips-belta-200g', "Cassava Chips", "キャッサバチップス", id, "Chips & Noodles", "Belta", "200g", 325, NULL, "/media/products/cassava-chips-belta-200g.webp", 22, 4.1, 0, 0, 0 FROM product_categories WHERE branch_id = 1 AND slug = "snacks-sweets";

-- Products transcribed from Nagoya Cravings Price Database (PDF).
-- price = tax-inclusive PDF price; price_excl = PDF price without tax.
-- NC-003 retains the PDF amounts, which imply a 14% rate.
INSERT INTO products
  (branch_id, slug, name, name_jp, category_id, sub_category, brand, weight, price, price_excl, tax_percent, old_price, image, stock, rating, is_new, is_popular, is_ramadan)
SELECT pdf_product.branch_id, pdf_product.slug, pdf_product.name, NULL, category.id, pdf_product.sub_category, NULL, pdf_product.weight, pdf_product.price, pdf_product.price_excl, pdf_product.tax_percent, pdf_product.old_price, NULL, 0, 0, 0, 0, 0
FROM (
  SELECT 1 AS branch_id, 'nc-001-zeeba-premium-basmati' AS slug, 'Zeeba Premium Basmati' AS name, 'Rice & Flour' AS sub_category, 'cooking' AS category_slug, '5kg' AS weight, 4104 AS price, 3800 AS price_excl, 8.00 AS tax_percent, NULL AS old_price
  UNION ALL SELECT 1, 'nc-002-basmati-rice-mehran', 'Basmati Rice Mehran', 'Rice & Flour', 'cooking', '1kg', 918, 850, 8.00, NULL
  UNION ALL SELECT 1, 'nc-003-japanese-rice-a-ise-new-crop', 'Japanese Rice (A) Ise, new crop', 'Rice & Flour', 'cooking', '10kg', 4104, 3600, 14.00, NULL
  UNION ALL SELECT 1, 'nc-004-ambika-chakki-fresh-atta-nepal', 'Ambika Chakki Fresh Atta (Nepal)', 'Rice & Flour', 'cooking', '1kg', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-005-ambika-rozana-basmati-rice', 'Ambika Rozana Basmati Rice', 'Rice & Flour', 'cooking', '5kg', 4536, 4200, 8.00, NULL
  UNION ALL SELECT 1, 'nc-006-moyda-al-mani', 'Moyda Al-Mani', 'Rice & Flour', 'cooking', '1kg', 313, 290, 8.00, NULL
  UNION ALL SELECT 1, 'nc-007-green-moong-split-dal-chilka', 'Green Moong Split Dal (Chilka)', 'Dal & Beans', 'beans-dry-fruits', '1kg', 496, 460, 8.00, NULL
  UNION ALL SELECT 1, 'nc-008-white-chana', 'White Chana', 'Dal & Beans', 'beans-dry-fruits', '1kg', 518, 480, 8.00, NULL
  UNION ALL SELECT 1, 'nc-009-black-chana', 'Black Chana', 'Dal & Beans', 'beans-dry-fruits', '1kg', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-010-black-eye-beans', 'Black Eye Beans', 'Dal & Beans', 'beans-dry-fruits', '1kg', 496, 460, 8.00, NULL
  UNION ALL SELECT 1, 'nc-011-kwati-mix-beans', 'Kwati (Mix Beans)', 'Dal & Beans', 'beans-dry-fruits', '1kg', 464, 430, 8.00, NULL
  UNION ALL SELECT 1, 'nc-012-toor-arhar-dal', 'Toor (Arhar) Dal', 'Dal & Beans', 'beans-dry-fruits', '1kg', 594, 550, 8.00, NULL
  UNION ALL SELECT 1, 'nc-013-mix-dal', 'Mix Dal', 'Dal & Beans', 'beans-dry-fruits', '1kg', 464, 430, 8.00, NULL
  UNION ALL SELECT 1, 'nc-014-mung-dal-yellow', 'Mung Dal Yellow', 'Dal & Beans', 'beans-dry-fruits', '1kg', 475, 440, 8.00, NULL
  UNION ALL SELECT 1, 'nc-015-masoor-whole-football', 'Masoor Whole (Football)', 'Dal & Beans', 'beans-dry-fruits', '1kg', 345, 320, 8.00, NULL
  UNION ALL SELECT 1, 'nc-016-century-mix-masala', 'Century Mix Masala', 'Spices & Masala', 'masala-spice', '325g', 669, 620, 8.00, NULL
  UNION ALL SELECT 1, 'nc-017-paprika-powder', 'Paprika Powder', 'Spices & Masala', 'masala-spice', '1kg', 1512, 1400, 8.00, NULL
  UNION ALL SELECT 1, 'nc-018-paprika-spain', 'Paprika Spain', 'Spices & Masala', 'masala-spice', '100g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-019-ambika-food-color-red', 'Ambika Food Color Red', 'Spices & Masala', 'masala-spice', '100g', 885, 820, 8.00, NULL
  UNION ALL SELECT 1, 'nc-020-ambika-food-color-yellow', 'Ambika Food Color Yellow', 'Spices & Masala', 'masala-spice', '100g', 885, 820, 8.00, NULL
  UNION ALL SELECT 1, 'nc-021-bhumi-timur-dana', 'Bhumi Timur Dana', 'Spices & Masala', 'masala-spice', '50g', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-022-turmeric-powder', 'Turmeric Powder', 'Spices & Masala', 'masala-spice', '100g', 270, 250, 8.00, NULL
  UNION ALL SELECT 1, 'nc-023-cumin-powder', 'Cumin Powder', 'Spices & Masala', 'masala-spice', '100g', 291, 270, 8.00, NULL
  UNION ALL SELECT 1, 'nc-024-fried-onion-white', 'Fried Onion White', 'Spices & Masala', 'masala-spice', '500g', 788, 730, 8.00, NULL
  UNION ALL SELECT 1, 'nc-025-black-pepper-powder', 'Black Pepper Powder', 'Spices & Masala', 'masala-spice', '50g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-026-nutmeg-whole', 'Nutmeg Whole', 'Spices & Masala', 'masala-spice', '25g', 259, 240, 8.00, NULL
  UNION ALL SELECT 1, 'nc-027-chili-powder-hot', 'Chili Powder Hot', 'Spices & Masala', 'masala-spice', '100g', 270, 250, 8.00, NULL
  UNION ALL SELECT 1, 'nc-028-coriander-powder', 'Coriander Powder', 'Spices & Masala', 'masala-spice', '100g', 237, 220, 8.00, NULL
  UNION ALL SELECT 1, 'nc-029-ambika-garam-masala', 'Ambika Garam Masala', 'Spices & Masala', 'masala-spice', '50g', 194, 180, 8.00, NULL
  UNION ALL SELECT 1, 'nc-030-star-anise-whole', 'Star Anise Whole', 'Spices & Masala', 'masala-spice', '20g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-031-brown-cardamom-whole', 'Brown Cardamom Whole', 'Spices & Masala', 'masala-spice', '50g', 810, 750, 8.00, NULL
  UNION ALL SELECT 1, 'nc-032-khejur-gur-date-sugar', 'Khejur Gur (Date Sugar)', 'Spices & Masala', 'masala-spice', '500g', 658, 610, 8.00, NULL
  UNION ALL SELECT 1, 'nc-033-fenugreek-seed-methi', 'Fenugreek Seed (Methi)', 'Spices & Masala', 'masala-spice', '100g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-034-mustard-seed-black-al-mani', 'Mustard Seed Black Al-Mani', 'Spices & Masala', 'masala-spice', '100g', 205, 190, 8.00, NULL
  UNION ALL SELECT 1, 'nc-035-basil-seed-al-mani', 'Basil Seed Al-Mani', 'Spices & Masala', 'masala-spice', '1 pkt', 356, 330, 8.00, NULL
  UNION ALL SELECT 1, 'nc-036-ajwain-seed-rajkamal', 'Ajwain Seed Rajkamal', 'Spices & Masala', 'masala-spice', '100g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-037-tejpata-bay-leaf-small', 'Tejpata (Bay Leaf) small', 'Spices & Masala', 'masala-spice', '1 pkt', 226, 210, 8.00, NULL
  UNION ALL SELECT 1, 'nc-038-black-pepper-powder-al-mani', 'Black Pepper Powder Al-Mani', 'Spices & Masala', 'masala-spice', '50g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-039-coriander-whole-rajkamal', 'Coriander Whole Rajkamal', 'Spices & Masala', 'masala-spice', '100g', 216, 200, 8.00, NULL
  UNION ALL SELECT 1, 'nc-040-darchini-cinnamon-stick', 'Darchini (Cinnamon Stick)', 'Spices & Masala', 'masala-spice', '100g', 388, 360, 8.00, NULL
  UNION ALL SELECT 1, 'nc-041-long-clove-al-mani', 'Long (Clove) Al-Mani', 'Spices & Masala', 'masala-spice', '50g', 259, 240, 8.00, NULL
  UNION ALL SELECT 1, 'nc-042-turmeric-powder-al-mani', 'Turmeric Powder Al-Mani', 'Spices & Masala', 'masala-spice', '400g', 561, 520, 8.00, NULL
  UNION ALL SELECT 1, 'nc-043-chilli-powder-al-mani', 'Chilli Powder Al-Mani', 'Spices & Masala', 'masala-spice', '400g', 777, 720, 8.00, NULL
  UNION ALL SELECT 1, 'nc-044-coriander-powder-al-mani', 'Coriander Powder Al-Mani', 'Spices & Masala', 'masala-spice', '400g', 572, 530, 8.00, NULL
  UNION ALL SELECT 1, 'nc-045-cumin-powder-al-mani', 'Cumin Powder Al-Mani', 'Spices & Masala', 'masala-spice', '400g', 972, 900, 8.00, NULL
  UNION ALL SELECT 1, 'nc-046-ahmed-yakhni-pullao-masala', 'Ahmed Yakhni Pullao Masala', 'Spices & Masala', 'masala-spice', '55g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-047-ahmed-special-nihari-masala', 'Ahmed Special Nihari Masala', 'Spices & Masala', 'masala-spice', '70g', 259, 240, 8.00, NULL
  UNION ALL SELECT 1, 'nc-048-ahmed-tandoori-chicken-masala', 'Ahmed Tandoori Chicken Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-049-ahmed-chicken-tikka-bbq-masala', 'Ahmed Chicken Tikka BBQ Masala', 'Spices & Masala', 'masala-spice', '50g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-050-ahmed-seekh-kabab-bbq-masala', 'Ahmed Seekh Kabab BBQ Masala', 'Spices & Masala', 'masala-spice', '50g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-051-ahmed-chicken-masala', 'Ahmed Chicken Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-052-ahmed-shami-kabab-masala', 'Ahmed Shami Kabab Masala', 'Spices & Masala', 'masala-spice', '50g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-053-ahmed-chat-masala', 'Ahmed Chat Masala', 'Spices & Masala', 'masala-spice', '50g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-054-ahmed-tikka-boti-bbq-masala', 'Ahmed Tikka Boti BBQ Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-055-ahmed-chapli-kebab-masala', 'Ahmed Chapli Kebab Masala', 'Spices & Masala', 'masala-spice', '100g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-056-ahmed-keema-masala', 'Ahmed Keema Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-057-ahmed-karahi-fry-balti-gosht-masala', 'Ahmed Karahi/Fry/Balti Gosht Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-058-ahmed-achar-gosht-masala', 'Ahmed Achar Gosht Masala', 'Spices & Masala', 'masala-spice', '45g', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-059-ahmed-kofta-masala', 'Ahmed Kofta Masala', 'Spices & Masala', 'masala-spice', '1 pack', 248, 230, 8.00, NULL
  UNION ALL SELECT 1, 'nc-060-rose-water', 'Rose Water', 'Oil, Paste & Water', 'cooking', '200ml', 475, 440, 8.00, NULL
  UNION ALL SELECT 1, 'nc-061-sunflower-oil', 'Sunflower Oil', 'Oil, Paste & Water', 'cooking', '5L', 2268, 2100, 8.00, NULL
  UNION ALL SELECT 1, 'nc-062-mustard-oil', 'Mustard Oil', 'Oil, Paste & Water', 'cooking', '500ml', 540, 500, 8.00, NULL
  UNION ALL SELECT 1, 'nc-063-mustard-oil', 'Mustard Oil', 'Oil, Paste & Water', 'cooking', '1L', 972, 900, 8.00, NULL
  UNION ALL SELECT 1, 'nc-064-tamarind-tetul', 'Tamarind (Tetul)', 'Oil, Paste & Water', 'cooking', '1 pkt', 345, 320, 8.00, NULL
  UNION ALL SELECT 1, 'nc-065-ginger-paste', 'Ginger Paste', 'Oil, Paste & Water', 'cooking', '900g', 745, 690, 8.00, NULL
  UNION ALL SELECT 1, 'nc-066-garlic-paste', 'Garlic Paste', 'Oil, Paste & Water', 'cooking', '900g', 745, 690, 8.00, NULL
  UNION ALL SELECT 1, 'nc-067-kewra-water', 'Kewra Water', 'Oil, Paste & Water', 'cooking', '200ml', 378, 350, 8.00, NULL
  UNION ALL SELECT 1, 'nc-068-ginger-garlic-mix-padma', 'Ginger & Garlic Mix Padma', 'Oil, Paste & Water', 'cooking', '1kg', 799, 740, 8.00, NULL
  UNION ALL SELECT 1, 'nc-069-chicken-whole-sadia', 'Chicken Whole (Sadia)', 'Frozen Meat', 'meat-fish', '900g', 637, 590, 8.00, NULL
  UNION ALL SELECT 1, 'nc-070-mutton-with-bone-khasi-dry-cut', 'Mutton with Bone Khasi (Dry Cut)', 'Frozen Meat', 'meat-fish', '1kg', 1566, 1450, 8.00, NULL
  UNION ALL SELECT 1, 'nc-071-mutton-gutka', 'Mutton Gutka', 'Frozen Meat', 'meat-fish', '2kg', 3898, 3610, 8.00, NULL
  UNION ALL SELECT 1, 'nc-072-mutton-shank', 'Mutton Shank', 'Frozen Meat', 'meat-fish', '1kg', 2170, 2010, 8.00, NULL
  UNION ALL SELECT 1, 'nc-073-mix-bakra', 'Mix Bakra', 'Frozen Meat', 'meat-fish', '1kg', 1566, 1450, 8.00, NULL
  UNION ALL SELECT 1, 'nc-074-beef-tripe', 'Beef Tripe', 'Frozen Meat', 'meat-fish', '1kg', 1058, 980, 8.00, NULL
  UNION ALL SELECT 1, 'nc-075-chicken-leg-w-b', 'Chicken Leg W/B', 'Frozen Meat', 'meat-fish', '2kg', 1944, 1800, 8.00, NULL
  UNION ALL SELECT 1, 'nc-076-chicken-liver-tray-jagua', 'Chicken Liver Tray (Jagua)', 'Frozen Meat', 'meat-fish', '450g', 378, 350, 8.00, NULL
  UNION ALL SELECT 1, 'nc-077-chicken-gizzard-tray-jagua', 'Chicken Gizzard Tray (Jagua)', 'Frozen Meat', 'meat-fish', '450g', 421, 390, 8.00, NULL
  UNION ALL SELECT 1, 'nc-078-chicken-drumstick-tray', 'Chicken Drumstick Tray', 'Frozen Meat', 'meat-fish', '900g', 853, 790, 8.00, NULL
  UNION ALL SELECT 1, 'nc-079-duck-whole-thai', 'Duck Whole (Thai)', 'Frozen Meat', 'meat-fish', '1.6kg', 1609, 1490, 8.00, NULL
  UNION ALL SELECT 1, 'nc-080-chicken-tender-fillet', 'Chicken Tender Fillet', 'Frozen Meat', 'meat-fish', '700g', 961, 890, 8.00, NULL
  UNION ALL SELECT 1, 'nc-081-chicken-griller-brazil-frozen', 'Chicken Griller (Brazil, frozen)', 'Frozen Meat', 'meat-fish', '1.2kg', 788, 730, 8.00, NULL
  UNION ALL SELECT 1, 'nc-082-chicken-griller-brazil-frozen', 'Chicken Griller (Brazil, frozen)', 'Frozen Meat', 'meat-fish', '1kg', 734, 680, 8.00, NULL
  UNION ALL SELECT 1, 'nc-083-chicken-leg-meat-200g-up-brazil-frozen', 'Chicken Leg Meat 200g up (Brazil, frozen)', 'Frozen Meat', 'meat-fish', '1kg', 896, 830, 8.00, NULL
  UNION ALL SELECT 1, 'nc-084-beef-pickle-off-australia-chilled', 'Beef Pickle-off (Australia, chilled)', 'Frozen Meat', 'meat-fish', '1kg', 2484, 2300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-085-lotia-shutki-dry-fish-bd', 'Lotia Shutki (dry fish) BD', 'Frozen Fish', 'meat-fish', '200g', 702, 650, 8.00, NULL
  UNION ALL SELECT 1, 'nc-086-telapia-whole', 'Telapia Whole', 'Frozen Fish', 'meat-fish', '1 fish ~450g', 421, 390, 8.00, NULL
  UNION ALL SELECT 1, 'nc-087-ruhi-cut-clear', 'Ruhi Cut (Clear)', 'Frozen Fish', 'meat-fish', '1 pkt (~1kg?)', 853, 790, 8.00, NULL
  UNION ALL SELECT 1, 'nc-088-pangash-whole-slice', 'Pangash Whole Slice', 'Frozen Fish', 'meat-fish', '3kg up per 1kg', 756, 700, 8.00, NULL
  UNION ALL SELECT 1, 'nc-089-rupchanda-pomfret', 'Rupchanda (Pomfret)', 'Frozen Fish', 'meat-fish', '1 pkt (~800g?)', 1782, 1650, 8.00, NULL
  UNION ALL SELECT 1, 'nc-090-shing', 'Shing', 'Frozen Fish', 'meat-fish', '600g', 982, 910, 8.00, NULL
  UNION ALL SELECT 1, 'nc-091-deshi-koi-iqf', 'Deshi Koi IQF', 'Frozen Fish', 'meat-fish', '700g', 1134, 1050, 8.00, NULL
  UNION ALL SELECT 1, 'nc-092-pabda-iqf', 'Pabda IQF', 'Frozen Fish', 'meat-fish', '700g', 1209, 1120, 8.00, NULL
  UNION ALL SELECT 1, 'nc-093-baby-shrimp', 'Baby Shrimp', 'Frozen Fish', 'meat-fish', '300g', 540, 500, 8.00, NULL
  UNION ALL SELECT 1, 'nc-094-chicken-momo', 'Chicken Momo', 'Frozen Snacks & Bread', 'snacks-sweets', '25 pcs', 1058, 980, 8.00, NULL
  UNION ALL SELECT 1, 'nc-095-paneer-cube-gorkha', 'Paneer Cube (Gorkha)', 'Frozen Snacks & Bread', 'snacks-sweets', '500g', 1069, 990, 8.00, NULL
  UNION ALL SELECT 1, 'nc-096-dal-puri-golden', 'Dal Puri Golden', 'Frozen Snacks & Bread', 'snacks-sweets', '1 pkt', 453, 420, 8.00, NULL
  UNION ALL SELECT 1, 'nc-097-chicken-sausage-turkey', 'Chicken Sausage Turkey', 'Frozen Snacks & Bread', 'snacks-sweets', '340g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-098-chicken-karaage-brazil', 'Chicken Karaage (Brazil)', 'Frozen Snacks & Bread', 'snacks-sweets', '500g', 745, 690, 8.00, NULL
  UNION ALL SELECT 1, 'nc-099-chicken-nugget-brazil', 'Chicken Nugget (Brazil)', 'Frozen Snacks & Bread', 'snacks-sweets', '500g', 810, 750, 8.00, NULL
  UNION ALL SELECT 1, 'nc-100-classic-fried-chicken-tyson', 'Classic Fried Chicken Tyson', 'Frozen Snacks & Bread', 'snacks-sweets', '1.2kg', 1814, 1680, 8.00, NULL
  UNION ALL SELECT 1, 'nc-101-crispy-chicken-wing-stick-tyson', 'Crispy Chicken Wing Stick Tyson', 'Frozen Snacks & Bread', 'snacks-sweets', '1kg', 1393, 1290, 8.00, NULL
  UNION ALL SELECT 1, 'nc-102-buffalo-chicken-wing-stick-tyson', 'Buffalo Chicken Wing Stick Tyson', 'Frozen Snacks & Bread', 'snacks-sweets', '1kg', 1458, 1350, 8.00, NULL
  UNION ALL SELECT 1, 'nc-103-chicken-karaage-tyson', 'Chicken Karaage Tyson', 'Frozen Snacks & Bread', 'snacks-sweets', '1kg', 1274, 1180, 8.00, NULL
  UNION ALL SELECT 1, 'nc-104-parata-plain-kazi-farms', 'Parata Plain Kazi Farms', 'Frozen Snacks & Bread', 'snacks-sweets', '400g', 280, 260, 8.00, NULL
  UNION ALL SELECT 1, 'nc-105-jhatpot-low-fat-parata-pran', 'Jhatpot Low Fat Parata Pran', 'Frozen Snacks & Bread', 'snacks-sweets', '1200g', 777, 720, 8.00, NULL
  UNION ALL SELECT 1, 'nc-106-padma-frozen-tortillas-10-inch', 'Padma Frozen Tortillas 10 inch', 'Frozen Snacks & Bread', 'snacks-sweets', '1 pack', 594, 550, 8.00, NULL
  UNION ALL SELECT 1, 'nc-107-special-mix', 'Special Mix', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 1620, 1500, 8.00, NULL
  UNION ALL SELECT 1, 'nc-108-kalojam', 'Kalojam', 'Sweets (Baticrom)', 'snacks-sweets', '500g', 928, 860, 8.00, NULL
  UNION ALL SELECT 1, 'nc-109-laddu', 'Laddu', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 1058, 980, 8.00, NULL
  UNION ALL SELECT 1, 'nc-110-malai-chop', 'Malai Chop', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (500g)', 1166, 1080, 8.00, NULL
  UNION ALL SELECT 1, 'nc-111-mix-misty', 'Mix Misty', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (500g)', 928, 860, 8.00, NULL
  UNION ALL SELECT 1, 'nc-112-cream-jaman-cream-zaman', 'Cream Jaman ("cream zaman")', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 1188, 1100, 8.00, NULL
  UNION ALL SELECT 1, 'nc-113-rosgullah', 'Rosgullah', 'Sweets (Baticrom)', 'snacks-sweets', '500g', 928, 860, 8.00, NULL
  UNION ALL SELECT 1, 'nc-114-rosmalai', 'Rosmalai', 'Sweets (Baticrom)', 'snacks-sweets', '500g', 1155, 1070, 8.00, NULL
  UNION ALL SELECT 1, 'nc-115-shondesh', 'Shondesh', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (500g)', 1360, 1260, 8.00, NULL
  UNION ALL SELECT 1, 'nc-116-malai-roll', 'Malai Roll', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (300g)', 745, 690, 8.00, NULL
  UNION ALL SELECT 1, 'nc-117-namki', 'Namki', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-118-kheer-chomchom', 'Kheer Chomchom', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (400g)', 1166, 1080, 8.00, NULL
  UNION ALL SELECT 1, 'nc-119-malai-cream', 'Malai Cream', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (400g)', 1080, 1000, 8.00, NULL
  UNION ALL SELECT 1, 'nc-120-cream-chomchom', 'Cream Chomchom', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (400g)', 1080, 1000, 8.00, NULL
  UNION ALL SELECT 1, 'nc-121-doi', 'Doi', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (400g)', 540, 500, 8.00, NULL
  UNION ALL SELECT 1, 'nc-122-kheer-chop', 'Kheer Chop', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (200g)', 648, 600, 8.00, NULL
  UNION ALL SELECT 1, 'nc-123-peda', 'Peda', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 594, 550, 8.00, NULL
  UNION ALL SELECT 1, 'nc-124-sana-monjuri', 'Sana Monjuri', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (500g)', 1166, 1080, 8.00, NULL
  UNION ALL SELECT 1, 'nc-125-kachagullah', 'Kachagullah', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack (500g)', 1360, 1260, 8.00, NULL
  UNION ALL SELECT 1, 'nc-126-sponge-spone', 'Sponge ("spone")', 'Sweets (Baticrom)', 'snacks-sweets', '1 pack', 1134, 1050, 8.00, NULL
  UNION ALL SELECT 1, 'nc-127-center-fruit-gum', 'Center Fruit gum', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '5 pcs', 108, 100, 8.00, NULL
  UNION ALL SELECT 1, 'nc-128-waiwai-noodles-chicken', 'WaiWai Noodles Chicken', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '1 pc', 64, 60, 8.00, NULL
  UNION ALL SELECT 1, 'nc-129-waiwai-noodles-chicken', 'WaiWai Noodles Chicken', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '5 pcs', 356, 330, 8.00, NULL
  UNION ALL SELECT 1, 'nc-130-current-noodles-hot-red', 'Current Noodles Hot (Red)', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '5 pcs pack', 626, 580, 8.00, NULL
  UNION ALL SELECT 1, 'nc-131-panipuri-papad-premium', 'PaniPuri Papad Premium', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '200g', 291, 270, 8.00, NULL
  UNION ALL SELECT 1, 'nc-132-kurum-kurum-chiura', 'Kurum Kurum Chiura', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '450g', 453, 420, 8.00, NULL
  UNION ALL SELECT 1, 'nc-133-lachha-shemai-al-mani', 'Lachha Shemai Al-Mani', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '1 pkt', 270, 250, 8.00, NULL
  UNION ALL SELECT 1, 'nc-134-chanachur-bbq-al-mani', 'Chanachur BBQ Al-Mani', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '1 pkt', 226, 210, 8.00, NULL
  UNION ALL SELECT 1, 'nc-135-panipuri-al-mani', 'Panipuri Al-Mani', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '1 pkt', 291, 270, 8.00, NULL
  UNION ALL SELECT 1, 'nc-136-rice-flakes-cheera-al-mani', 'Rice Flakes (Cheera) Al-Mani', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '500g', 529, 490, 8.00, NULL
  UNION ALL SELECT 1, 'nc-137-dry-cake-al-mani', 'Dry Cake Al-Mani', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '1 pkt', 399, 370, 8.00, NULL
  UNION ALL SELECT 1, 'nc-138-fried-vermicelli-pheny', 'Fried Vermicelli (Pheny)', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '150g', 313, 290, 8.00, NULL
  UNION ALL SELECT 1, 'nc-139-jhal-muri', 'Jhal Muri', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '50g', 129, 120, 8.00, NULL
  UNION ALL SELECT 1, 'nc-140-ispahani-muri-puffed-rice', 'Ispahani Muri (Puffed Rice)', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '200g', 302, 280, 8.00, NULL
  UNION ALL SELECT 1, 'nc-141-ispahani-energy-max-biscuits', 'Ispahani Energy Max Biscuits', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '60g', 162, 150, 8.00, NULL
  UNION ALL SELECT 1, 'nc-142-ispahani-orange-biscuits', 'Ispahani Orange Biscuits', 'Snacks, Noodles & Biscuits', 'snacks-sweets', '60g', 162, 150, 8.00, NULL
  UNION ALL SELECT 1, 'nc-143-tokla-masala-tea', 'Tokla Masala Tea', 'Drinks & Tea', 'drinks-beverages', '200g', 345, 320, 8.00, NULL
  UNION ALL SELECT 1, 'nc-144-mango-juice-hajji-baba', 'Mango Juice (Hajji Baba)', 'Drinks & Tea', 'drinks-beverages', '2L', 702, 650, 8.00, NULL
  UNION ALL SELECT 1, 'nc-145-basil-mango-juice', 'Basil Mango Juice', 'Drinks & Tea', 'drinks-beverages', '1 btl', 194, 180, 8.00, NULL
  UNION ALL SELECT 1, 'nc-146-basil-lychee-juice', 'Basil Lychee Juice', 'Drinks & Tea', 'drinks-beverages', '1 btl', 194, 180, 8.00, NULL
  UNION ALL SELECT 1, 'nc-147-coconut-water-with-pulp', 'Coconut Water with Pulp', 'Drinks & Tea', 'drinks-beverages', '1 can', 129, 120, 8.00, NULL
  UNION ALL SELECT 1, 'nc-148-black-tea', 'Black Tea', 'Drinks & Tea', 'drinks-beverages', '450g', 896, 830, 8.00, NULL
  UNION ALL SELECT 1, 'nc-149-fresh-dhaniya-coriander-leaf', 'Fresh Dhaniya (Coriander leaf)', 'Fresh Veg & Fruit', 'fruits-vegetables', '100g', 216, 200, 8.00, NULL
  UNION ALL SELECT 1, 'nc-150-fresh-pomegranate', 'Fresh Pomegranate', 'Fresh Veg & Fruit', 'fruits-vegetables', '1 pc', 615, 570, 8.00, NULL
  UNION ALL SELECT 1, 'nc-151-red-onion', 'Red Onion', 'Fresh Veg & Fruit', 'fruits-vegetables', '1kg', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-152-fresh-garlic', 'Fresh Garlic', 'Fresh Veg & Fruit', 'fruits-vegetables', '1kg', 648, 600, 8.00, NULL
  UNION ALL SELECT 1, 'nc-153-green-chilli-thai', 'Green Chilli (Thai)', 'Fresh Veg & Fruit', 'fruits-vegetables', '200g', 270, 250, 8.00, NULL
  UNION ALL SELECT 1, 'nc-154-lemon-grass', 'Lemon Grass', 'Fresh Veg & Fruit', 'fruits-vegetables', '1 pkt', 313, 290, 8.00, NULL
  UNION ALL SELECT 1, 'nc-155-fresh-wood-apple', 'Fresh Wood Apple', 'Fresh Veg & Fruit', 'fruits-vegetables', '1kg', 1404, 1300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-156-moon-dates-branched', 'Moon Dates Branched', 'Dates & Dry Fruit', 'beans-dry-fruits', '500g', 594, 550, 8.00, NULL
  UNION ALL SELECT 1, 'nc-157-moon-dates', 'Moon Dates', 'Dates & Dry Fruit', 'beans-dry-fruits', '300g', 399, 370, 8.00, NULL
  UNION ALL SELECT 1, 'nc-158-moon-dates', 'Moon Dates', 'Dates & Dry Fruit', 'beans-dry-fruits', '500g', 604, 560, 8.00, NULL
  UNION ALL SELECT 1, 'nc-159-kismis-raisin-al-mani', 'Kismis (Raisin) Al-Mani', 'Dates & Dry Fruit', 'beans-dry-fruits', '400g', 864, 800, 8.00, NULL
  UNION ALL SELECT 1, 'nc-160-aloo-bokhara', 'Aloo Bokhara', 'Dates & Dry Fruit', 'beans-dry-fruits', '100g', 324, 300, 8.00, NULL
  UNION ALL SELECT 1, 'nc-161-plastic-masala-box-bagmati', 'Plastic Masala Box (Bagmati)', 'Non-food (10%)', 'cooking', '1 pc', 550, 500, 10.00, NULL
  UNION ALL SELECT 1, 'nc-162-agarbati-champa', 'Agarbati (Champa)', 'Non-food (10%)', 'cooking', '1 pc', 121, 110, 10.00, NULL
  UNION ALL SELECT 1, 'nc-163-agarbati-sandal', 'Agarbati (Sandal)', 'Non-food (10%)', 'cooking', '1 pc', 121, 110, 10.00, NULL
) AS pdf_product
JOIN product_categories AS category
  ON category.branch_id = pdf_product.branch_id AND category.slug = pdf_product.category_slug;

-- No inventory quantities were supplied; start every seeded product at zero stock.
UPDATE products SET stock = 0;

-- JAN-13 style barcode per product (45 + zero-padded id)
UPDATE products SET barcode = CONCAT('45', LPAD(id, 11, '0'));
