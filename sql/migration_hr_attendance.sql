CREATE TABLE IF NOT EXISTS hr_attendance (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  branch_id       INT UNSIGNED NOT NULL,
  profile_id      INT UNSIGNED NOT NULL,
  attendance_date DATE NOT NULL,
  status          ENUM('present','absent','leave') NOT NULL,
  in_time         TIME NULL,
  out_time        TIME NULL,
  notes           VARCHAR(255) NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hr_attendance_profile_date (profile_id, attendance_date),
  KEY idx_hr_attendance_branch_date (branch_id, attendance_date),
  CONSTRAINT fk_hr_attendance_branch FOREIGN KEY (branch_id) REFERENCES branches(id),
  CONSTRAINT fk_hr_attendance_profile FOREIGN KEY (profile_id) REFERENCES hr_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB;
