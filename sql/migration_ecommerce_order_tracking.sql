USE a2techno_nagoya_cravings;

ALTER TABLE ecommerce_orders
  ADD COLUMN tracking_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL UNIQUE
  AFTER stock_deducted;
