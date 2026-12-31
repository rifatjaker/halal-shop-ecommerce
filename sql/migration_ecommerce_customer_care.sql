USE a2techno_nagoya_cravings;

-- Customer Care links for the public website footer. Empty values hide a link.
CREATE TABLE IF NOT EXISTS ecommerce_customer_care_settings (
  id                    TINYINT UNSIGNED PRIMARY KEY,
  halal_certificate_url VARCHAR(2048) NOT NULL DEFAULT '',
  contact_phone         VARCHAR(32) NOT NULL DEFAULT '',
  whatsapp_url          VARCHAR(2048) NOT NULL DEFAULT '',
  updated_by            INT UNSIGNED NULL,
  updated_at            DATETIME NOT NULL,
  CONSTRAINT fk_ecommerce_customer_care_admin
    FOREIGN KEY (updated_by) REFERENCES admin_users(id)
) ENGINE=InnoDB;

INSERT IGNORE INTO ecommerce_customer_care_settings
  (id, halal_certificate_url, contact_phone, whatsapp_url, updated_by, updated_at)
VALUES (1, '', '', '', NULL, CURRENT_TIMESTAMP);
