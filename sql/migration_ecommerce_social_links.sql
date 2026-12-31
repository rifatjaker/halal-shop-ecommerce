-- Website footer social links managed from the EC Control Panel.
CREATE TABLE IF NOT EXISTS ecommerce_social_links (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  label      VARCHAR(80)  NOT NULL,
  icon       VARCHAR(32)  NOT NULL,
  url        VARCHAR(2048) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ecommerce_social_links_order (sort_order, id)
) ENGINE=InnoDB;
