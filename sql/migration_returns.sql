-- ============================================================
-- Migration: customer product returns
-- ------------------------------------------------------------
-- Use this on a LIVE database that already has the shop running.
-- It ONLY adds the two new return tables — nothing is dropped,
-- nothing is re-seeded, and the existing catalog/stock/sales
-- data stays exactly as it is.
--
-- cPanel → phpMyAdmin → select the DB → Import → this file
-- CLI:  mysql -u a2techno_nagoya_cravings -p a2techno_nagoya_cravings < migration_returns.sql
-- ============================================================
USE a2techno_nagoya_cravings;

-- One row per return (a customer bringing goods back to the shop).
CREATE TABLE IF NOT EXISTS pos_returns (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sale_id        BIGINT UNSIGNED NOT NULL,          -- the ORIGINAL sale being returned
  return_no      VARCHAR(24)  NOT NULL UNIQUE,      -- e.g. R-20260108-A1B2C3
  staff_id       INT UNSIGNED NOT NULL,             -- manager who processed the return
  reason         VARCHAR(255) NULL,                 -- customer said why (defective, wrong item…)
  refund_method  ENUM('cash','card','emoney','qr','store_credit') NOT NULL DEFAULT 'cash',
  total_refunded INT UNSIGNED NOT NULL,             -- JPY tax-inclusive amount given back
  tax_refunded   INT UNSIGNED NOT NULL,             -- included tax portion of the refund
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_returns_sale  FOREIGN KEY (sale_id)  REFERENCES sales(id),
  CONSTRAINT fk_returns_staff FOREIGN KEY (staff_id) REFERENCES pos_staff(id),
  INDEX idx_returns_sale (sale_id),
  INDEX idx_returns_created (created_at)
) ENGINE=InnoDB;

-- One row per returned line item (qty = units that came back).
CREATE TABLE IF NOT EXISTS pos_return_items (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  return_id    BIGINT UNSIGNED NOT NULL,
  sale_item_id BIGINT UNSIGNED NOT NULL,            -- the line item of the original sale
  product_id   INT UNSIGNED NOT NULL,
  qty          INT UNSIGNED NOT NULL,               -- how many units came back
  unit_price   INT UNSIGNED NOT NULL,               -- price snapshot from the original sale
  CONSTRAINT fk_ritem_return    FOREIGN KEY (return_id)    REFERENCES pos_returns(id) ON DELETE CASCADE,
  CONSTRAINT fk_ritem_saleitem  FOREIGN KEY (sale_item_id) REFERENCES sale_items(id),
  CONSTRAINT fk_ritem_product   FOREIGN KEY (product_id)   REFERENCES products(id),
  INDEX idx_ritem_saleitem (sale_item_id)
) ENGINE=InnoDB;
