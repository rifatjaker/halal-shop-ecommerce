CREATE TABLE IF NOT EXISTS restaurant_sessions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id INT UNSIGNED NOT NULL,
  table_id INT UNSIGNED NOT NULL,
  status ENUM('open','bill_requested','checked_out','cancelled') NOT NULL DEFAULT 'open',
  bill_requested_at TIMESTAMP NULL,
  payment_method VARCHAR(20) NULL,
  checked_out_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_restaurant_sessions_branch (branch_id),
  CONSTRAINT fk_restaurant_sessions_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_restaurant_session_table FOREIGN KEY (table_id) REFERENCES restaurant_tables(id)
) ENGINE=InnoDB;

SET @has_session_column = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'restaurant_orders' AND COLUMN_NAME = 'session_id'
);
SET @add_session_column = IF(@has_session_column = 0,
  'ALTER TABLE restaurant_orders ADD COLUMN session_id BIGINT UNSIGNED NULL AFTER table_id',
  'SELECT 1');
PREPARE stmt FROM @add_session_column;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_session_index = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'restaurant_orders' AND INDEX_NAME = 'idx_restaurant_orders_session'
);
SET @add_session_index = IF(@has_session_index = 0,
  'CREATE INDEX idx_restaurant_orders_session ON restaurant_orders(session_id)',
  'SELECT 1');
PREPARE stmt FROM @add_session_index;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

