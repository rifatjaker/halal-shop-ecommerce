-- Store the latest delivery details for signed-in website customers.
USE a2techno_nagoya_cravings;

CREATE TABLE IF NOT EXISTS ecommerce_customer_profiles (
  customer_id INT UNSIGNED PRIMARY KEY,
  phone       VARCHAR(32) NOT NULL DEFAULT '',
  postal_code VARCHAR(20) NOT NULL DEFAULT '',
  address     VARCHAR(500) NOT NULL DEFAULT '',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ecommerce_customer_profiles_customer
    FOREIGN KEY (customer_id) REFERENCES ecommerce_customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
