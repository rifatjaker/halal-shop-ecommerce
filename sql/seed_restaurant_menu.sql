-- Nagoya Cravings menu from Nagoya_Cravings_PhotoMenu_A4.
-- Requires sql/schema.sql, sql/migration_restaurant.sql, and the BRANCH-1 branch.
-- Copy sql/restaurant_menu_images/*.jpg to PRIVATE_ROOT/uploads/restaurant/
-- before importing so the /media/restaurant/... image URLs resolve.
-- Price variants are separate orderable items because the ordering UI has no
-- modifier/variant selector. Items without a food photo in the PDF use NULL.

SET NAMES utf8mb4;

START TRANSACTION;

INSERT INTO restaurant_menu_items
  (branch_id, name, name_jp, description, price, image_url, category, is_available, sort_order)
SELECT branch.id, menu.name, menu.name_jp, menu.description, menu.price,
       menu.image_url, menu.category, 1, menu.sort_order
FROM branches AS branch
CROSS JOIN (
  SELECT 'Singara (1 pc)' AS name, 'シンガラ (1個)' AS name_jp,
         'Bengali pastry with spiced potato and vegetables (1 piece).' AS description,
         270.00 AS price, '/media/restaurant/menu-01.jpg' AS image_url, 'Snacks' AS category, 1 AS sort_order
  UNION ALL SELECT 'Singara (2 pcs)', 'シンガラ (2個)', 'Bengali pastry with spiced potato and vegetables (2 pieces).', 500.00, '/media/restaurant/menu-01.jpg', 'Snacks', 2
  UNION ALL SELECT 'Chicken Samucha (1 pc)', 'チキンサムチャ (1個)', 'Crispy triangle pastry with spiced chicken (1 piece).', 320.00, '/media/restaurant/menu-02.jpg', 'Snacks', 3
  UNION ALL SELECT 'Chicken Samucha (2 pcs)', 'チキンサムチャ (2個)', 'Crispy triangle pastry with spiced chicken (2 pieces).', 600.00, '/media/restaurant/menu-02.jpg', 'Snacks', 4
  UNION ALL SELECT 'Chicken Creamy Patties (1 pc)', 'チキンクリーミーパティ (1個)', 'Flaky puff pastry with creamy chicken (1 piece).', 350.00, '/media/restaurant/menu-03.jpg', 'Snacks', 5
  UNION ALL SELECT 'Chicken Creamy Patties (2 pcs)', 'チキンクリーミーパティ (2個)', 'Flaky puff pastry with creamy chicken (2 pieces).', 680.00, '/media/restaurant/menu-03.jpg', 'Snacks', 6
  UNION ALL SELECT 'Chicken Vegetable Spring Roll (1 pc)', 'チキン野菜春巻き (1本)', 'Crispy rolls with chicken and vegetables (1 piece).', 200.00, '/media/restaurant/menu-04.jpg', 'Snacks', 7
  UNION ALL SELECT 'Chicken Vegetable Spring Roll (2 pcs)', 'チキン野菜春巻き (2本)', 'Crispy rolls with chicken and vegetables (2 pieces).', 390.00, '/media/restaurant/menu-04.jpg', 'Snacks', 8
  UNION ALL SELECT 'Potato Fry - Regular', 'フライドポテト (レギュラー)', 'Golden, crispy potato fries. Regular portion.', 399.00, '/media/restaurant/menu-05.jpg', 'Snacks', 9
  UNION ALL SELECT 'Potato Fry - Special Flavor', 'フライドポテト (特製フレーバー)', 'Golden, crispy potato fries with a special flavor.', 470.00, '/media/restaurant/menu-05.jpg', 'Snacks', 10
  UNION ALL SELECT 'Chicken Karaage (3 pcs)', '鶏の唐揚げ (3個)', 'Juicy Japanese-style halal fried chicken (3 pieces).', 550.00, '/media/restaurant/menu-06.jpg', 'Snacks', 11
  UNION ALL SELECT 'Seekh Kebab (2 pcs)', 'シークケバブ (2本)', 'Grilled spiced minced meat skewers (2 pieces).', 649.00, '/media/restaurant/menu-07.jpg', 'Snacks', 12
  UNION ALL SELECT 'Chicken Shawarma / Kebab Wrap', 'チキンシャワルマ／ケバブラップ', 'Chicken, vegetables, and garlic sauce in a warm wrap.', 750.00, '/media/restaurant/menu-08.jpg', 'Snacks', 13
  UNION ALL SELECT 'Chicken Fry (3 pcs)', 'チキンフライ (3個)', 'Crispy, golden fried chicken (3 pieces).', 575.00, NULL, 'Snacks', 14
  UNION ALL SELECT 'Buffalo Chicken Wings (3 pcs)', 'バッファローチキンウィング (3本)', 'Wings tossed in tangy, spicy buffalo sauce (3 pieces).', 649.00, '/media/restaurant/menu-10.jpg', 'Snacks', 15
  UNION ALL SELECT 'Crispy Chicken Wings (3 pcs)', 'クリスピーチキンウィング (3本)', 'Golden, crunchy fried chicken wings (3 pieces).', 661.00, '/media/restaurant/menu-11.jpg', 'Snacks', 16
  UNION ALL SELECT 'Chicken Nuggets (5 pcs)', 'チキンナゲット (5個)', 'Bite-size golden chicken nuggets (5 pieces).', 290.00, NULL, 'Snacks', 17
  UNION ALL SELECT 'Classic Burger - Single', 'クラシックバーガー (単品)', 'Juicy patty, lettuce, and tomato in a soft bun.', 399.00, NULL, 'Burgers & Kids', 18
  UNION ALL SELECT 'Classic Burger - Set', 'クラシックバーガー (セット)', 'Juicy patty, lettuce, and tomato in a soft bun. Set includes potato fries and a drink.', 849.00, NULL, 'Burgers & Kids', 19
  UNION ALL SELECT 'Crispy Chicken Burger - Single', 'クリスピーチキンバーガー (単品)', 'Crispy chicken fillet, lettuce, and tomato.', 470.00, '/media/restaurant/menu-14.jpg', 'Burgers & Kids', 20
  UNION ALL SELECT 'Crispy Chicken Burger - Set', 'クリスピーチキンバーガー (セット)', 'Crispy chicken fillet, lettuce, and tomato. Set includes potato fries and a drink.', 920.00, '/media/restaurant/menu-14.jpg', 'Burgers & Kids', 21
  UNION ALL SELECT 'Kids'' Plate', 'キッズプレート', 'Chicken nuggets, potato fries, and a drink.', 720.00, NULL, 'Burgers & Kids', 22
  UNION ALL SELECT 'White Sauce Pasta', 'ホワイトソースパスタ', 'Pasta in a creamy white sauce with chicken.', 1050.00, NULL, 'Noodles & Soup', 23
  UNION ALL SELECT 'Fried Noodles (Yakisoba / Chowmein)', '焼きそば／チャウミン', 'Stir-fried noodles with chicken and vegetables.', 850.00, '/media/restaurant/menu-17.jpg', 'Noodles & Soup', 24
  UNION ALL SELECT 'Haleem - Single', 'ハリーム (単品)', 'Slow-cooked stew of meat, lentils, and grains.', 750.00, '/media/restaurant/menu-18.jpg', 'Curry & Sets', 25
  UNION ALL SELECT 'Haleem - Paratha & Drink Set', 'ハリーム (パラタ・ドリンクセット)', 'Slow-cooked stew of meat, lentils, and grains. Served with paratha and a drink.', 1200.00, '/media/restaurant/menu-18.jpg', 'Curry & Sets', 26
  UNION ALL SELECT 'Nihari - Single', 'ニハリ (単品)', 'Rich, slow-cooked spiced beef stew.', 1200.00, NULL, 'Curry & Sets', 27
  UNION ALL SELECT 'Nihari - Roti / Paratha Set', 'ニハリ (ロティ／パラタセット)', 'Rich, slow-cooked spiced beef stew. Served with roti or paratha.', 1500.00, NULL, 'Curry & Sets', 28
  UNION ALL SELECT 'Nihari - Roti / Paratha & Drink Set', 'ニハリ (ロティ／パラタ・ドリンクセット)', 'Rich, slow-cooked spiced beef stew. Served with roti or paratha and a drink.', 1700.00, NULL, 'Curry & Sets', 29
  UNION ALL SELECT 'White Chicken Soup - Single', 'ホワイトチキンスープ (単品)', 'Light, creamy chicken soup.', 800.00, NULL, 'Noodles & Soup', 30
  UNION ALL SELECT 'White Chicken Soup - Roti / Paratha & Drink Set', 'ホワイトチキンスープ (ロティ／パラタ・ドリンクセット)', 'Light, creamy chicken soup. Served with roti or paratha and a drink.', 1200.00, NULL, 'Noodles & Soup', 31
  UNION ALL SELECT 'Beef Curry - Single', 'ビーフカレー (単品)', 'Rich, slow-cooked beef curry.', 800.00, '/media/restaurant/menu-21.jpg', 'Curry & Sets', 32
  UNION ALL SELECT 'Beef Curry - Roti / Paratha & Drink Set', 'ビーフカレー (ロティ／パラタ・ドリンクセット)', 'Rich, slow-cooked beef curry. Served with roti or paratha and a drink.', 1200.00, '/media/restaurant/menu-21.jpg', 'Curry & Sets', 33
  UNION ALL SELECT 'Beef Curry - Rice & Drink Set', 'ビーフカレー (ライス・ドリンクセット)', 'Rich, slow-cooked beef curry. Served with rice and a drink.', 1250.00, '/media/restaurant/menu-21.jpg', 'Curry & Sets', 34
  UNION ALL SELECT 'Beef Curry - Rice, Roti / Paratha & Drink Set', 'ビーフカレー (ライス・ロティ／パラタ・ドリンクセット)', 'Rich, slow-cooked beef curry. Served with rice, roti or paratha, and a drink.', 1550.00, '/media/restaurant/menu-21.jpg', 'Curry & Sets', 35
  UNION ALL SELECT 'Chicken Curry - Single', 'チキンカレー (単品)', 'Home-style chicken curry with potatoes.', 700.00, '/media/restaurant/menu-22.jpg', 'Curry & Sets', 36
  UNION ALL SELECT 'Chicken Curry - Roti / Paratha & Drink Set', 'チキンカレー (ロティ／パラタ・ドリンクセット)', 'Home-style chicken curry with potatoes. Served with roti or paratha and a drink.', 1050.00, '/media/restaurant/menu-22.jpg', 'Curry & Sets', 37
  UNION ALL SELECT 'Chicken Curry - Rice & Drink Set', 'チキンカレー (ライス・ドリンクセット)', 'Home-style chicken curry with potatoes. Served with rice and a drink.', 1100.00, '/media/restaurant/menu-22.jpg', 'Curry & Sets', 38
  UNION ALL SELECT 'Chicken Curry - Roti / Paratha, Rice, Vegetable & Drink Set', 'チキンカレー (ロティ／パラタ・ライス・野菜・ドリンクセット)', 'Home-style chicken curry with potatoes. Served with roti or paratha, rice, vegetables, and a drink.', 1400.00, '/media/restaurant/menu-22.jpg', 'Curry & Sets', 39
  UNION ALL SELECT 'Fish Curry (Pabda / Tengra / Rui) - Single', 'フィッシュカレー (パブダ／テングラ／ルイ) (単品)', 'Bengali-style river fish curry.', 750.00, NULL, 'Curry & Sets', 40
  UNION ALL SELECT 'Fish Curry (Pabda / Tengra / Rui) - Rice & Drink Set', 'フィッシュカレー (パブダ／テングラ／ルイ) (ライス・ドリンクセット)', 'Bengali-style river fish curry. Served with rice and a drink.', 1300.00, NULL, 'Curry & Sets', 41
  UNION ALL SELECT 'Vegetable Dish', '野菜料理', 'Seasonal vegetables cooked with spices.', 550.00, NULL, 'Kebab & Vegetable', 42
  UNION ALL SELECT 'Seekh Kebab (2 pcs) - Roti / Paratha & Drink Set', 'シークケバブ (2本) (ロティ／パラタ・ドリンクセット)', 'Grilled spiced minced meat skewers (2 pieces), served with roti or paratha and a drink.', 1100.00, '/media/restaurant/menu-25.jpg', 'Kebab & Vegetable', 43
  UNION ALL SELECT 'Malai Kebab - Single', 'マライケバブ (単品)', 'Creamy, mildly spiced grilled chicken.', 750.00, NULL, 'Kebab & Vegetable', 44
  UNION ALL SELECT 'Malai Kebab - Roti / Paratha & Drink Set', 'マライケバブ (ロティ／パラタ・ドリンクセット)', 'Creamy, mildly spiced grilled chicken. Served with roti or paratha and a drink.', 1250.00, NULL, 'Kebab & Vegetable', 45
  UNION ALL SELECT 'Chicken Biryani', 'チキンビリヤニ', 'Fragrant basmati rice layered with spiced chicken.', 1050.00, NULL, 'Biryani Set', 46
  UNION ALL SELECT 'Beef Biryani', 'ビーフビリヤニ', 'Fragrant spiced rice with tender beef.', 1380.00, '/media/restaurant/menu-28.jpg', 'Biryani Set', 47
  UNION ALL SELECT 'Mutton Pulao', 'マトンプラオ', 'Aromatic rice cooked with mutton.', 1450.00, '/media/restaurant/menu-29.jpg', 'Biryani Set', 48
  UNION ALL SELECT 'Chicken Pulao / Roast Pulao', 'チキンプラオ／ローストプラオ', 'Bengali-style festive rice with chicken.', 1300.00, NULL, 'Biryani Set', 49
  UNION ALL SELECT 'Fried Rice & Karaage', '炒飯＆唐揚げ', 'Fried rice served with chicken karaage.', 1200.00, NULL, 'Biryani Set', 50
  UNION ALL SELECT 'Teriyaki Chicken Bento', '照り焼きチキン弁当', 'Rice and teriyaki chicken.', 700.00, '/media/restaurant/menu-32.jpg', 'Bento', 51
  UNION ALL SELECT 'Karaage Bento', '唐揚げ弁当', 'Rice and chicken karaage.', 680.00, '/media/restaurant/menu-33.jpg', 'Bento', 52
  UNION ALL SELECT 'Teriyaki Chicken Fried Rice Bento', '照り焼きチキン炒飯弁当', 'Fried rice and teriyaki chicken.', 850.00, NULL, 'Bento', 53
  UNION ALL SELECT 'Karaage Fried Rice Bento', '唐揚げ炒飯弁当', 'Fried rice and chicken karaage.', 830.00, NULL, 'Bento', 54
  UNION ALL SELECT 'Sizzling Chicken Fried Rice Bento', 'シズリングチキン炒飯弁当', 'Fried rice and sizzling chicken.', 900.00, NULL, 'Bento', 55
  UNION ALL SELECT 'Chicken Biryani Bento', 'チキンビリヤニ弁当', 'Fragrant chicken biryani in a bento box.', 700.00, NULL, 'Bento', 56
  UNION ALL SELECT 'Ice Cream', 'アイスクリーム', 'Ice cream dessert.', 350.00, '/media/restaurant/menu-38.jpg', 'Dessert', 57
  UNION ALL SELECT 'Semai', 'セマイ', 'Traditional sweet vermicelli dessert.', 380.00, '/media/restaurant/menu-39.jpg', 'Dessert', 58
  UNION ALL SELECT 'Choco Flan', 'チョコフラン', 'Chocolate flan dessert.', 480.00, NULL, 'Dessert', 59
  UNION ALL SELECT 'Chai', 'チャイ', 'Traditional chai tea.', 320.00, NULL, 'Drinks', 60
  UNION ALL SELECT 'Soft Drink - Coca-Cola', 'ソフトドリンク - コカ・コーラ', 'Coca-Cola.', 207.00, NULL, 'Drinks', 61
  UNION ALL SELECT 'Soft Drink - Fanta', 'ソフトドリンク - ファンタ', 'Fanta.', 207.00, NULL, 'Drinks', 62
  UNION ALL SELECT 'Soft Drink - Sprite', 'ソフトドリンク - スプライト', 'Sprite.', 207.00, NULL, 'Drinks', 63
  UNION ALL SELECT 'Soft Drink - Ginger Ale', 'ソフトドリンク - ジンジャーエール', 'Ginger ale.', 207.00, NULL, 'Drinks', 64
  UNION ALL SELECT 'Mango Lassi', 'マンゴーラッシー', 'Mango yogurt drink.', 345.00, NULL, 'Drinks', 65
) AS menu
WHERE branch.branch_code = 'BRANCH-1'
  AND NOT EXISTS (
    SELECT 1
    FROM restaurant_menu_items AS existing
    WHERE existing.branch_id = branch.id
      AND existing.name = menu.name
  );

COMMIT;
