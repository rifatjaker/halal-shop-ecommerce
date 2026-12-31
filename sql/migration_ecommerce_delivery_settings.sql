USE a2techno_nagoya_cravings;

-- Import after admin_users exists. Existing settings are preserved.
CREATE TABLE IF NOT EXISTS ecommerce_delivery_settings (
  id                       TINYINT UNSIGNED PRIMARY KEY,
  delivery_fee             INT UNSIGNED NOT NULL,
  free_delivery_threshold  INT UNSIGNED NOT NULL,
  updated_by               INT UNSIGNED NULL,
  updated_at               DATETIME NOT NULL,
  CONSTRAINT fk_ecommerce_delivery_settings_admin
    FOREIGN KEY (updated_by) REFERENCES admin_users(id)
) ENGINE=InnoDB;

INSERT IGNORE INTO ecommerce_delivery_settings
  (id, delivery_fee, free_delivery_threshold, updated_by, updated_at)
VALUES (1, 900, 10000, NULL, CURRENT_TIMESTAMP);
