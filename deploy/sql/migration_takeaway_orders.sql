-- ============================================================
-- Restaurant takeaway / parcel orders
-- Existing table orders stay unchanged.
-- ============================================================
USE a2techno_nagoya_cravings;

ALTER TABLE restaurant_orders
  MODIFY table_id INT UNSIGNED NULL,
  ADD COLUMN order_type ENUM('table','takeaway') NOT NULL DEFAULT 'table' AFTER branch_id,
  ADD COLUMN customer_name VARCHAR(120) NULL AFTER order_no,
  ADD COLUMN customer_phone VARCHAR(32) NULL AFTER customer_name;

ALTER TABLE restaurant_order_items
  ADD COLUMN description TEXT NULL AFTER name;

UPDATE restaurant_orders
SET order_type = 'table'
WHERE order_type IS NULL OR order_type = '';
