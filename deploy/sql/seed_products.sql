-- ============================================================
-- seed_products.sql — mock products migrated into `products`
-- Generated from frontend/src/data/mockData.js
-- Images already copied to PRIVATE_ROOT/uploads/{products,categories}
-- barcode = '45' + LPAD(id,11,'0')  (JAN-13, 13 digits)
-- Idempotent: re-running replaces the catalog rows.
-- ============================================================
USE a2techno_nagoya_cravings;

-- categories (slug already used as mock id)
INSERT INTO product_categories (slug, name) VALUES ('most-popular', 'Most Popular')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('ramadan-special', 'Ramadan Special')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('meat-fish', 'Meat & Fish')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('masala-spice', 'Masala & Spice')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('fruits-vegetables', 'Fruits & Vegetables')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('cooking', 'Cooking')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('drinks-beverages', 'Drinks & Beverages')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('snacks-sweets', 'Snacks & Sweets')
  ON DUPLICATE KEY UPDATE name=VALUES(name);
INSERT INTO product_categories (slug, name) VALUES ('beans-dry-fruits', 'Beans & Dry Fruits')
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

-- JAN-13 style barcode per product (45 + zero-padded id)
UPDATE products SET barcode = CONCAT('45', LPAD(id, 11, '0'));
