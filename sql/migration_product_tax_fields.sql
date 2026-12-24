ALTER TABLE products
  ADD COLUMN price_excl DECIMAL(10,2) NULL AFTER price,
  ADD COLUMN tax_percent DECIMAL(5,2) NOT NULL DEFAULT 10.00 AFTER price_excl;

UPDATE products
SET price_excl = ROUND(price / 1.10, 2)
WHERE price_excl IS NULL;
