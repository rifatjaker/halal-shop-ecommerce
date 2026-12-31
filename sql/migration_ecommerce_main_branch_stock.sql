-- Select one online-fulfillment branch and enable online stock reservation.
-- Run after migration_branch_system.sql and migration_ecommerce_orders.sql.
-- Existing ecommerce orders remain stock_deducted=0; resolve open orders before rollout.
USE a2techno_nagoya_cravings;

ALTER TABLE branches
  ADD COLUMN is_main TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN main_branch_key TINYINT
    GENERATED ALWAYS AS (CASE WHEN is_main = 1 THEN 1 ELSE NULL END) STORED,
  ADD UNIQUE KEY uq_branches_single_main (main_branch_key);

SET @main_branch_id := (
  SELECT id
    FROM branches
   WHERE is_active = 1
   ORDER BY id
   LIMIT 1
);
UPDATE branches
   SET is_main = (id = @main_branch_id);

ALTER TABLE ecommerce_orders
  MODIFY status ENUM('pending','confirmed','out_for_delivery','delivered','rejected','cancelled')
    NOT NULL DEFAULT 'pending',
  ADD COLUMN stock_deducted TINYINT(1) NOT NULL DEFAULT 0 AFTER status;
