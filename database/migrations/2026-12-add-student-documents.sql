-- =====================================================================
-- Migration: student past-year documents (Grade 9, 10, 11, 12 registration)
-- Run ONCE on the live MySQL database. It is safe to run again
-- (CREATE TABLE IF NOT EXISTS) and it does not touch existing data.
--
--   mysql -u USER -p DBNAME < database/migrations/2026-12-add-student-documents.sql
--
-- NOTE: the server also creates this table automatically when it starts
-- (backend/config/more-schema.js), so running this script by hand is optional.
-- =====================================================================

CREATE TABLE IF NOT EXISTS student_documents (
  id               INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  student_id       INT NOT NULL,                 -- students.user_id
  academic_year_id INT NULL,                     -- year the student was registering for
  class_id         INT NULL,                     -- class the student was registering for
  kind             VARCHAR(40) NOT NULL,         -- e.g. grade6_certificate
  original_name    VARCHAR(100) NOT NULL,
  mime             VARCHAR(50) NOT NULL,
  size             INT NOT NULL,
  data             LONGBLOB NOT NULL,
  uploaded_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sd_student (student_id, kind),
  KEY idx_sd_group (academic_year_id, class_id),
  CONSTRAINT fk_sd_student FOREIGN KEY (student_id)
    REFERENCES students(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_sd_year FOREIGN KEY (academic_year_id)
    REFERENCES academic_years(id) ON DELETE SET NULL,
  CONSTRAINT fk_sd_class FOREIGN KEY (class_id)
    REFERENCES classes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
