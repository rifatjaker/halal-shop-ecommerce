ALTER TABLE pos_staff
  MODIFY role ENUM('cashier','restaurant_staff','manager','admin') NOT NULL DEFAULT 'cashier';

INSERT INTO pos_staff (staff_code, full_name, role, password_hash)
VALUES ('ADMIN', 'POS Administrator', 'admin', '$2y$12$5iBSRyU.4LQII0kutd1fruWjhaQQAwuF1PTBLnl507x06mv5LiaR2')
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name), role='admin';
