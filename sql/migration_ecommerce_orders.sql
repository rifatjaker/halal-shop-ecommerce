USE a2techno_nagoya_cravings;

-- Base website checkout order history. Apply migration_ecommerce_main_branch_stock.sql
-- afterward to enable main-branch stock reservation and cancellation handling.
CREATE TABLE IF NOT EXISTS ecommerce_orders (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_no             VARCHAR(32) NOT NULL UNIQUE,
  customer_name        VARCHAR(120) NOT NULL,
  email                VARCHAR(190) NOT NULL,
  phone                VARCHAR(32) NOT NULL,
  postal_code          VARCHAR(20) NOT NULL,
  address              VARCHAR(500) NOT NULL,
  payment_method       ENUM('cod','paypay') NOT NULL,
  payment_status       ENUM('pending','received') NOT NULL DEFAULT 'pending',
  status               ENUM('pending','confirmed','out_for_delivery','delivered','rejected') NOT NULL DEFAULT 'pending',
  subtotal             INT UNSIGNED NOT NULL,
  delivery_fee         INT UNSIGNED NOT NULL,
  total                INT UNSIGNED NOT NULL,
  rejection_reason     VARCHAR(500) NULL,
  delivered_at         DATETIME NULL,
  payment_received_at  DATETIME NULL,
  payment_received_by  INT UNSIGNED NULL,
  updated_by           INT UNSIGNED NULL,
  created_at           DATETIME NOT NULL,
  updated_at           DATETIME NOT NULL,
  KEY idx_ecommerce_orders_created (created_at),
  KEY idx_ecommerce_orders_status_created (status, created_at),
  KEY idx_ecommerce_orders_delivered (delivered_at),
  KEY idx_ecommerce_orders_payment_received (payment_status, payment_method, payment_received_at),
  CONSTRAINT fk_ecommerce_orders_payment_admin
    FOREIGN KEY (payment_received_by) REFERENCES admin_users(id),
  CONSTRAINT fk_ecommerce_orders_updated_admin
    FOREIGN KEY (updated_by) REFERENCES admin_users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ecommerce_order_items (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id      BIGINT UNSIGNED NOT NULL,
  product_id    INT UNSIGNED NOT NULL,
  product_name  VARCHAR(160) NOT NULL,
  qty           SMALLINT UNSIGNED NOT NULL,
  unit_price    INT UNSIGNED NOT NULL,
  line_total    INT UNSIGNED NOT NULL,
  KEY idx_ecommerce_order_items_order (order_id),
  KEY idx_ecommerce_order_items_product (product_id),
  CONSTRAINT fk_ecommerce_order_items_order
    FOREIGN KEY (order_id) REFERENCES ecommerce_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_ecommerce_order_items_product
    FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB;
