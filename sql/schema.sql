-- ============================================================
-- Halal Mart — shared database schema (in-store POS + EC site)
-- MySQL 8.x
--
-- cPanel/phpMyAdmin: আগে a2techno_nagoya_cravings DB টা select করুন,
-- তারপর এই ফাইল import করুন (DB টা cPanel MySQL Wizard থেকে আগেই তৈরি হবে)।
-- CLI: mysql -u a2techno_nagoya_cravings -p a2techno_nagoya_cravings < schema.sql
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

DELIMITER //
DROP TRIGGER IF EXISTS tr_branches_max_three_before_insert//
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

-- In-store POS staff (login audience: "pos")
CREATE TABLE IF NOT EXISTS pos_staff (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id     INT UNSIGNED NOT NULL,
  staff_code    VARCHAR(32)  NOT NULL,                 -- login ID, e.g. TANAKA
  full_name     VARCHAR(80)  NOT NULL,
  role          ENUM('cashier','restaurant_staff','manager','admin') NOT NULL DEFAULT 'cashier',
  password_hash VARCHAR(255) NOT NULL,                  -- password_hash(PASSWORD_BCRYPT)
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pos_staff_branch_code (branch_id, staff_code),
  CONSTRAINT fk_pos_staff_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- Japan-based HR profiles and basic salary information
CREATE TABLE IF NOT EXISTS hr_profiles (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id            INT UNSIGNED NOT NULL,
  employee_code        VARCHAR(32) NOT NULL,
  full_name            VARCHAR(120) NOT NULL,
  japanese_name        VARCHAR(120) NULL,
  nationality          VARCHAR(80) NULL,
  phone                VARCHAR(30) NULL,
  address              VARCHAR(255) NULL,
  residence_status     VARCHAR(120) NULL,
  residence_card_expiry DATE NULL,
  passport_number      VARCHAR(80) NULL,
  passport_expiry      DATE NULL,
  employment_type      ENUM('full_time','part_time','contract') NOT NULL DEFAULT 'full_time',
  monthly_salary       DECIMAL(10,2) NULL,
  pay_day              TINYINT UNSIGNED NULL,
  jaru_card_url        VARCHAR(255) NULL,
  residence_card_url   VARCHAR(255) NULL,
  passport_copy_url    VARCHAR(255) NULL,
  created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hr_profiles_branch_code (branch_id, employee_code),
  CONSTRAINT fk_hr_profiles_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- Daily HR attendance (one record per employee per date)
CREATE TABLE IF NOT EXISTS hr_attendance (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id       INT UNSIGNED NOT NULL,
  profile_id      INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  status          ENUM('present','absent','leave') NOT NULL,
  in_time         TIME NULL,
  out_time        TIME NULL,
  notes           VARCHAR(255) NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hr_attendance_profile_date (profile_id, attendance_date),
  KEY idx_hr_attendance_branch_date (branch_id, attendance_date),
  CONSTRAINT fk_hr_attendance_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_hr_attendance_profile FOREIGN KEY (profile_id) REFERENCES hr_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Login audit (every successful POS login is recorded)
CREATE TABLE IF NOT EXISTS pos_login_audit (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id   INT UNSIGNED NOT NULL,
  staff_id    INT UNSIGNED NOT NULL,
  jti         CHAR(36)     NOT NULL,                   -- JWT id (for revocation lists later)
  ip          VARCHAR(45)      NOT NULL,
  logged_in_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_staff FOREIGN KEY (staff_id) REFERENCES pos_staff(id) ON DELETE CASCADE,
  CONSTRAINT fk_audit_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- EC admin panel accounts (login audience: "admin") — separate system
CREATE TABLE IF NOT EXISTS admin_users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(120) NOT NULL UNIQUE,
  full_name     VARCHAR(80)  NOT NULL,
  role          ENUM('admin') NOT NULL DEFAULT 'admin',
  password_hash VARCHAR(255) NOT NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Products shared by BOTH the EC storefront and the in-store POS
-- (the ecommerce mock product table migrates here in the next step)
CREATE TABLE IF NOT EXISTS products (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id   INT UNSIGNED NOT NULL,
  slug        VARCHAR(160) NOT NULL,
  name        VARCHAR(160) NOT NULL,
  name_jp     VARCHAR(160) NULL,
  category_id INT UNSIGNED NULL,
  sub_category VARCHAR(80) NULL,
  brand       VARCHAR(80)  NULL,
  weight      VARCHAR(40)  NULL,
  price       INT UNSIGNED NOT NULL,                 -- JPY, tax-inclusive
  price_excl  DECIMAL(10,2) NULL,                    -- JPY, tax-exclusive
  tax_percent DECIMAL(5,2) NOT NULL DEFAULT 10.00,  -- tax rate used for calculation
  old_price   INT UNSIGNED NULL,                     -- pre-discount price (null = no sale)
  image       VARCHAR(255) NULL,                     -- /media/products/<file> (private storage)
  barcode     VARCHAR(48)  NULL,                     -- JAN/EAN-13 or Code 128 (any printable ASCII ≤ 48)
  stock       INT SIGNED   NOT NULL DEFAULT 0,       -- shared stock: POS sales decrement, EC shows sold-out at 0
  rating      DECIMAL(2,1) NOT NULL DEFAULT 0.0,
  is_new      TINYINT(1)   NOT NULL DEFAULT 0,
  is_popular  TINYINT(1)   NOT NULL DEFAULT 0,
  is_ramadan  TINYINT(1)   NOT NULL DEFAULT 0,
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_products_branch_slug (branch_id, slug),
  UNIQUE KEY uq_products_branch_barcode (branch_id, barcode),
  INDEX idx_products_branch (branch_id),
  INDEX idx_products_barcode (barcode),
  INDEX idx_products_category (category_id),
  CONSTRAINT fk_products_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- Manufacturer/packet barcodes. One product may have many unique packet barcodes.
CREATE TABLE IF NOT EXISTS product_barcodes (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id  INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  barcode    VARCHAR(48) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_barcodes_branch_barcode (branch_id, barcode),
  KEY idx_product_barcodes_branch (branch_id),
  KEY idx_product_barcodes_product (product_id),
  CONSTRAINT fk_product_barcodes_product
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_product_barcodes_branch
    FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_categories (
  id    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id INT UNSIGNED NOT NULL,
  slug  VARCHAR(64) NOT NULL,
  name  VARCHAR(80) NOT NULL,
  emoji VARCHAR(8)  NULL,
  UNIQUE KEY uq_product_categories_branch_slug (branch_id, slug),
  INDEX idx_product_categories_branch (branch_id),
  CONSTRAINT fk_product_categories_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- ------ seed data ------
-- POS staff (password '1234' — bcrypt hashed; change in production!)
INSERT INTO pos_staff (branch_id, staff_code, full_name, role, password_hash) VALUES
 (1, 'TANAKA',  'Taro Tanaka', 'cashier', '$2y$12$5iBSRyU.4LQII0kutd1fruWjhaQQAwuF1PTBLnl507x06mv5LiaR2'),
 (1, 'MANAGER', 'Hanako Sato', 'manager', '$2y$12$5iBSRyU.4LQII0kutd1fruWjhaQQAwuF1PTBLnl507x06mv5LiaR2'),
 (1, 'ADMIN', 'POS Administrator', 'admin', '$2y$12$5iBSRyU.4LQII0kutd1fruWjhaQQAwuF1PTBLnl507x06mv5LiaR2')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name);

-- EC admin (admin@halalmart.jp / admin1234)
INSERT INTO admin_users (email, full_name, password_hash) VALUES
 ('admin@halalmart.jp', 'EC Admin', '$2y$12$5D77DjCmIjM.mr0uvqTsV.nWlMDTR/ZsRFXhm0S54v7RTG9WV8EuO')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name);

INSERT INTO product_categories (branch_id, slug, name) VALUES
 (1, 'most-popular','Most Popular'),(1, 'ramadan-special','Ramadan Special'),
 (1, 'meat-fish','Meat & Fish'),(1, 'masala-spice','Masala & Spice'),
 (1, 'fruits-vegetables','Fruits & Vegetables'),(1, 'cooking','Cooking'),
 (1, 'drinks-beverages','Drinks & Beverages'),(1, 'snacks-sweets','Snacks & Sweets'),
 (1, 'beans-dry-fruits','Beans & Dry Fruits')
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- POS sales (each checkout = one row; stock decrement is transactional)
CREATE TABLE IF NOT EXISTS sales (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id      INT UNSIGNED NOT NULL,
  staff_id       INT UNSIGNED NOT NULL,
  payment_method ENUM('cash','card','emoney','qr') NOT NULL DEFAULT 'cash',
  total          INT UNSIGNED NOT NULL,            -- JPY tax-inclusive
  tax_incl       INT UNSIGNED NOT NULL,            -- included consumption tax portion
  deposit        INT UNSIGNED NOT NULL DEFAULT 0,  -- cash tendered (cash only)
  change_given   INT UNSIGNED NOT NULL DEFAULT 0,
  receipt_no     VARCHAR(24)  NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sales_branch_receipt (branch_id, receipt_no),
  INDEX idx_sales_branch (branch_id),
  CONSTRAINT fk_sales_staff FOREIGN KEY (staff_id) REFERENCES pos_staff(id),
  CONSTRAINT fk_sales_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sale_items (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id  INT UNSIGNED NOT NULL,
  sale_id    BIGINT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  qty        INT UNSIGNED NOT NULL,
  unit_price INT UNSIGNED NOT NULL,               -- JPY tax-inclusive at sale time
  CONSTRAINT fk_items_sale    FOREIGN KEY (sale_id)    REFERENCES sales(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_items_branch FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

-- ============================================================
-- PRODUCT RETURNS (customer brings goods back → manager refunds)
-- One return = one row in pos_returns + N rows in pos_return_items.
-- The returned stock goes BACK into `products.stock` (the same
-- shared stock the POS sells from and the EC site displays).
-- ============================================================
CREATE TABLE IF NOT EXISTS pos_returns (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id      INT UNSIGNED NOT NULL,
  sale_id        BIGINT UNSIGNED NOT NULL,          -- the ORIGINAL sale being returned
  return_no      VARCHAR(24)  NOT NULL,             -- e.g. R-20260108-A1B2C3
  staff_id       INT UNSIGNED NOT NULL,             -- manager who processed the return
  reason         VARCHAR(255) NULL,                 -- customer said why (defective, wrong item…)
  refund_method  ENUM('cash','card','emoney','qr','store_credit') NOT NULL DEFAULT 'cash',
  total_refunded INT UNSIGNED NOT NULL,             -- JPY tax-inclusive amount given back
  tax_refunded   INT UNSIGNED NOT NULL,             -- included tax portion of the refund
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_returns_sale  FOREIGN KEY (sale_id)  REFERENCES sales(id),
  CONSTRAINT fk_returns_staff FOREIGN KEY (staff_id) REFERENCES pos_staff(id),
  CONSTRAINT fk_returns_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  UNIQUE KEY uq_pos_returns_branch_return_no (branch_id, return_no),
  INDEX idx_returns_sale (sale_id),
  INDEX idx_returns_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pos_return_items (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id    INT UNSIGNED NOT NULL,
  return_id    BIGINT UNSIGNED NOT NULL,
  sale_item_id BIGINT UNSIGNED NOT NULL,            -- the line item of the original sale
  product_id   INT UNSIGNED NOT NULL,
  qty          INT UNSIGNED NOT NULL,               -- how many units came back
  unit_price   INT UNSIGNED NOT NULL,               -- price snapshot from the original sale
  CONSTRAINT fk_ritem_return    FOREIGN KEY (return_id)    REFERENCES pos_returns(id) ON DELETE CASCADE,
  CONSTRAINT fk_ritem_saleitem  FOREIGN KEY (sale_item_id) REFERENCES sale_items(id),
  CONSTRAINT fk_ritem_product   FOREIGN KEY (product_id)   REFERENCES products(id),
  CONSTRAINT fk_ritem_branch    FOREIGN KEY (branch_id)    REFERENCES branches(id),
  INDEX idx_ritem_saleitem (sale_item_id)
) ENGINE=InnoDB;
