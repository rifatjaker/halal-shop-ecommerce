-- ============================================================
-- Multi-branch foundation
-- Existing data becomes Branch-1.
-- Maximum 3 branches is enforced by the insert trigger.
-- ============================================================
USE a2techno_nagoya_cravings;

CREATE TABLE IF NOT EXISTS branches (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_code VARCHAR(32) NOT NULL UNIQUE,
  name        VARCHAR(120) NOT NULL,
  address     VARCHAR(255) NULL,
  phone       VARCHAR(32) NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO branches (id, branch_code, name)
VALUES (1, 'BRANCH-1', 'Branch-1');

DROP TRIGGER IF EXISTS tr_branches_max_three_before_insert;
DELIMITER //
CREATE TRIGGER tr_branches_max_three_before_insert
BEFORE INSERT ON branches
FOR EACH ROW
BEGIN
  IF (SELECT COUNT(*) FROM branches) >= 3 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Maximum 3 branches allowed';
  END IF;
END//
DELIMITER ;

ALTER TABLE pos_staff
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX staff_code;
UPDATE pos_staff SET branch_id = 1 WHERE branch_id IS NULL;
ALTER TABLE pos_staff
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_pos_staff_branch_code (branch_id, staff_code),
  ADD CONSTRAINT fk_pos_staff_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE pos_login_audit
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE pos_login_audit a
JOIN pos_staff s ON s.id = a.staff_id
SET a.branch_id = s.branch_id
WHERE a.branch_id IS NULL;
ALTER TABLE pos_login_audit
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_pos_login_audit_branch (branch_id),
  ADD CONSTRAINT fk_pos_login_audit_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE product_categories
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX slug;
UPDATE product_categories SET branch_id = 1 WHERE branch_id IS NULL;
ALTER TABLE product_categories
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_product_categories_branch_slug (branch_id, slug),
  ADD INDEX idx_product_categories_branch (branch_id),
  ADD CONSTRAINT fk_product_categories_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE products
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX slug,
  DROP INDEX barcode;
UPDATE products SET branch_id = 1 WHERE branch_id IS NULL;
ALTER TABLE products
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_products_branch_slug (branch_id, slug),
  ADD UNIQUE KEY uq_products_branch_barcode (branch_id, barcode),
  ADD INDEX idx_products_branch (branch_id),
  ADD CONSTRAINT fk_products_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE product_barcodes
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE product_barcodes pb
JOIN products p ON p.id = pb.product_id
SET pb.branch_id = p.branch_id
WHERE pb.branch_id IS NULL;
ALTER TABLE product_barcodes
  MODIFY branch_id INT UNSIGNED NOT NULL,
  DROP INDEX uq_product_barcodes_barcode,
  ADD UNIQUE KEY uq_product_barcodes_branch_barcode (branch_id, barcode),
  ADD INDEX idx_product_barcodes_branch (branch_id),
  ADD CONSTRAINT fk_product_barcodes_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE sales
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX receipt_no;
UPDATE sales s
JOIN pos_staff p ON p.id = s.staff_id
SET s.branch_id = p.branch_id
WHERE s.branch_id IS NULL;
ALTER TABLE sales
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_sales_branch_receipt (branch_id, receipt_no),
  ADD INDEX idx_sales_branch (branch_id),
  ADD CONSTRAINT fk_sales_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE sale_items
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE sale_items si
JOIN sales s ON s.id = si.sale_id
SET si.branch_id = s.branch_id
WHERE si.branch_id IS NULL;
ALTER TABLE sale_items
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_sale_items_branch (branch_id),
  ADD CONSTRAINT fk_sale_items_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE pos_returns
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX return_no;
UPDATE pos_returns r
JOIN sales s ON s.id = r.sale_id
SET r.branch_id = s.branch_id
WHERE r.branch_id IS NULL;
ALTER TABLE pos_returns
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_pos_returns_branch_return_no (branch_id, return_no),
  ADD INDEX idx_pos_returns_branch (branch_id),
  ADD CONSTRAINT fk_pos_returns_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE pos_return_items
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE pos_return_items ri
JOIN pos_returns r ON r.id = ri.return_id
SET ri.branch_id = r.branch_id
WHERE ri.branch_id IS NULL;
ALTER TABLE pos_return_items
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_pos_return_items_branch (branch_id),
  ADD CONSTRAINT fk_pos_return_items_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

-- Restaurant tables are created by migration_restaurant.sql.
ALTER TABLE restaurant_tables
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX table_number;
UPDATE restaurant_tables SET branch_id = 1 WHERE branch_id IS NULL;
ALTER TABLE restaurant_tables
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_restaurant_tables_branch_number (branch_id, table_number),
  ADD INDEX idx_restaurant_tables_branch (branch_id),
  ADD CONSTRAINT fk_restaurant_tables_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE restaurant_menu_items
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE restaurant_menu_items SET branch_id = 1 WHERE branch_id IS NULL;
ALTER TABLE restaurant_menu_items
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_restaurant_menu_items_branch (branch_id),
  ADD CONSTRAINT fk_restaurant_menu_items_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE restaurant_orders
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id,
  DROP INDEX order_no;
UPDATE restaurant_orders o
JOIN restaurant_tables t ON t.id = o.table_id
SET o.branch_id = t.branch_id
WHERE o.branch_id IS NULL;
ALTER TABLE restaurant_orders
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD UNIQUE KEY uq_restaurant_orders_branch_order_no (branch_id, order_no),
  ADD INDEX idx_restaurant_orders_branch (branch_id),
  ADD CONSTRAINT fk_restaurant_orders_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE restaurant_order_items
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE restaurant_order_items oi
JOIN restaurant_orders o ON o.id = oi.order_id
SET oi.branch_id = o.branch_id
WHERE oi.branch_id IS NULL;
ALTER TABLE restaurant_order_items
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_restaurant_order_items_branch (branch_id),
  ADD CONSTRAINT fk_restaurant_order_items_branch FOREIGN KEY (branch_id) REFERENCES branches(id);

ALTER TABLE restaurant_sessions
  ADD COLUMN branch_id INT UNSIGNED NULL AFTER id;
UPDATE restaurant_sessions rs
JOIN restaurant_tables t ON t.id = rs.table_id
SET rs.branch_id = t.branch_id
WHERE rs.branch_id IS NULL;
ALTER TABLE restaurant_sessions
  MODIFY branch_id INT UNSIGNED NOT NULL,
  ADD INDEX idx_restaurant_sessions_branch (branch_id),
  ADD CONSTRAINT fk_restaurant_sessions_branch FOREIGN KEY (branch_id) REFERENCES branches(id);
