CREATE TABLE IF NOT EXISTS product_barcodes (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  product_id INT UNSIGNED NOT NULL,
  barcode    VARCHAR(48) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_product_barcodes_barcode (barcode),
  KEY idx_product_barcodes_product (product_id),
  CONSTRAINT fk_product_barcodes_product
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Preserve existing primary barcodes as manufacturer barcodes.
INSERT IGNORE INTO product_barcodes (product_id, barcode)
SELECT id, barcode FROM products
WHERE barcode IS NOT NULL AND barcode <> '';
