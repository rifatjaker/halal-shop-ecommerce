-- ============================================================
-- Empty restaurant and POS transaction tables.
-- Run in cPanel phpMyAdmin on the LIVE database.
-- Existing products, menu, users, branches and categories stay intact.
-- ============================================================
USE a2techno_nagoya_cravings;

-- Delete child rows before parent rows.
DELETE FROM restaurant_order_items;
DELETE FROM restaurant_orders;

DELETE FROM pos_return_items;
DELETE FROM pos_returns;
DELETE FROM sale_items;
DELETE FROM sales;

-- Reset IDs so future transactions start from 1.
ALTER TABLE restaurant_order_items AUTO_INCREMENT = 1;
ALTER TABLE restaurant_orders AUTO_INCREMENT = 1;
ALTER TABLE pos_return_items AUTO_INCREMENT = 1;
ALTER TABLE pos_returns AUTO_INCREMENT = 1;
ALTER TABLE sale_items AUTO_INCREMENT = 1;
ALTER TABLE sales AUTO_INCREMENT = 1;
