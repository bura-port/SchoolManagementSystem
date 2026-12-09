CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  login_id VARCHAR(60) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('management', 'teacher', 'student') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  active_session_id VARCHAR(128) NULL,
  last_seen DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_login (login_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS classes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_classes_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_subjects_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS academic_years (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  is_current TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_years_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS semesters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  academic_year_id INT NOT NULL,
  name VARCHAR(50) NOT NULL,
  is_current TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_semesters (academic_year_id, name),
  FOREIGN KEY (academic_year_id) REFERENCES academic_years(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS teachers (
  user_id INT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS students (
  user_id INT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  class_id INT NOT NULL,
  year_id INT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (year_id) REFERENCES academic_years(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS enrollments (
  student_id INT NOT NULL,
  academic_year_id INT NOT NULL,
  class_id INT NOT NULL,
  PRIMARY KEY (student_id, academic_year_id),
  FOREIGN KEY (student_id) REFERENCES students(user_id),
  FOREIGN KEY (academic_year_id) REFERENCES academic_years(id),
  FOREIGN KEY (class_id) REFERENCES classes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  teacher_id INT NOT NULL,
  class_id INT NOT NULL,
  subject_id INT NOT NULL,
  UNIQUE KEY uq_assignments (class_id, subject_id),
  FOREIGN KEY (teacher_id) REFERENCES teachers(user_id),
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS marks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  subject_id INT NOT NULL,
  semester_id INT NOT NULL,
  component ENUM('assignment', 'mid', 'final') NOT NULL DEFAULT 'final',
  score DOUBLE NOT NULL,
  status ENUM('draft', 'submitted', 'approved', 'returned') NOT NULL DEFAULT 'draft',
  entered_by INT NOT NULL,
  return_note VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_marks (student_id, subject_id, semester_id, component),
  CONSTRAINT chk_marks_score CHECK (score >= 0 AND score <= 100),
  FOREIGN KEY (student_id) REFERENCES students(user_id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id),
  FOREIGN KEY (semester_id) REFERENCES semesters(id),
  FOREIGN KEY (entered_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  mark_id INT NOT NULL,
  changed_by INT NOT NULL,
  action VARCHAR(40) NOT NULL,
  old_value VARCHAR(100) NULL,
  new_value VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (mark_id) REFERENCES marks(id),
  FOREIGN KEY (changed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS promotion_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  from_class_id INT NOT NULL,
  to_class_id INT NOT NULL,
  academic_year_id INT NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  note VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at DATETIME NULL,
  UNIQUE KEY uq_promotion (student_id, academic_year_id),
  FOREIGN KEY (student_id) REFERENCES students(user_id),
  FOREIGN KEY (from_class_id) REFERENCES classes(id),
  FOREIGN KEY (to_class_id) REFERENCES classes(id),
  FOREIGN KEY (academic_year_id) REFERENCES academic_years(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  elementary_school VARCHAR(100) NOT NULL,
  zone VARCHAR(60) NOT NULL,
  woreda VARCHAR(60) NOT NULL,
  kebele VARCHAR(60) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  phone2 VARCHAR(20) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS application_files (
  id INT AUTO_INCREMENT PRIMARY KEY,
  application_id INT NOT NULL,
  kind ENUM('grade8_certificate', 'grade6_certificate', 'transcript') NOT NULL,
  original_name VARCHAR(100) NOT NULL,
  mime VARCHAR(50) NOT NULL,
  size INT NOT NULL,
  data LONGBLOB NOT NULL,
  FOREIGN KEY (application_id) REFERENCES applications(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Past-year documents uploaded by students (Grade 9-12 registration)
CREATE TABLE IF NOT EXISTS) and it does not touch existing data.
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

CREATE TABLE IF NOT EXISTS announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  audience ENUM('all', 'teachers', 'students', 'public', 'applicants') NOT NULL DEFAULT 'all',
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_failures (
  fail_key VARCHAR(255) PRIMARY KEY,
  label VARCHAR(255) NOT NULL,
  fails INT NOT NULL,
  window_start BIGINT NOT NULL,
  locked_until BIGINT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  subject_id INT NOT NULL,
  class_id INT NOT NULL,
  date DATE NOT NULL,
  status ENUM('present', 'absent', 'late', 'excused') NOT NULL,
  marked_by INT NOT NULL,
  UNIQUE KEY uq_attendance (student_id, subject_id, date),
  FOREIGN KEY (student_id) REFERENCES students(user_id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id),
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (marked_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS timetable_periods (
  period INT PRIMARY KEY,
  label VARCHAR(100) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS timetable_slots (
  id INT AUTO_INCREMENT PRIMARY KEY,
  class_id INT NOT NULL,
  day INT NOT NULL,
  period INT NOT NULL,
  subject_id INT NOT NULL,
  UNIQUE KEY uq_slots (class_id, day, period),
  CONSTRAINT chk_slot_day CHECK (day BETWEEN 1 AND 6),
  CONSTRAINT chk_slot_period CHECK (period BETWEEN 1 AND 10),
  FOREIGN KEY (class_id) REFERENCES classes(id),
  FOREIGN KEY (subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Never-reused counters for login IDs (S001, T001...). See user.model.js.
CREATE TABLE IF NOT EXISTS id_counters (
  prefix VARCHAR(10) PRIMARY KEY,
  last_number INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO id_counters (prefix, last_number) VALUES ('S', 0), ('T', 0);

-- Two different numbers identify a student:
--   internal_id  = users.id / students.user_id  (e.g. 37)  -> used for joins only
--   student_code = users.login_id               (e.g. S001) -> what people see
CREATE OR REPLACE VIEW v_students AS
SELECT
  u.id       AS internal_id,
  u.login_id AS student_code,
  s.full_name,
  c.name     AS class_name,
  u.is_active
FROM students s
JOIN users u   ON u.id = s.user_id
JOIN classes c ON c.id = s.class_id;

CREATE OR REPLACE VIEW v_teachers AS
SELECT
  u.id       AS internal_id,
  u.login_id AS teacher_code,
  t.full_name,
  u.is_active
FROM teachers t
JOIN users u ON u.id = t.user_id;
