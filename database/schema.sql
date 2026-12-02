PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  login_id      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('management', 'teacher', 'student')),
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS classes (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS subjects (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS academic_years (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE,
  is_current INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS semesters (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
  name             TEXT    NOT NULL,
  is_current       INTEGER NOT NULL DEFAULT 0,
  UNIQUE (academic_year_id, name)
);

CREATE TABLE IF NOT EXISTS teachers (
  user_id   INTEGER PRIMARY KEY REFERENCES users(id),
  full_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  user_id   INTEGER PRIMARY KEY REFERENCES users(id),
  full_name TEXT    NOT NULL,
  class_id  INTEGER NOT NULL REFERENCES classes(id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id INTEGER NOT NULL REFERENCES teachers(user_id),
  class_id   INTEGER NOT NULL REFERENCES classes(id),
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  UNIQUE (class_id, subject_id)
);

CREATE TABLE IF NOT EXISTS marks (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(user_id),
  subject_id  INTEGER NOT NULL REFERENCES subjects(id),
  semester_id INTEGER NOT NULL REFERENCES semesters(id),
  score       REAL    NOT NULL CHECK (score >= 0 AND score <= 100),
  status      TEXT    NOT NULL DEFAULT 'draft'
              CHECK (status IN ('draft', 'submitted', 'approved', 'returned')),
  entered_by  INTEGER NOT NULL REFERENCES users(id),
  return_note TEXT,
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (student_id, subject_id, semester_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  mark_id    INTEGER NOT NULL REFERENCES marks(id),
  changed_by INTEGER NOT NULL REFERENCES users(id),
  action     TEXT    NOT NULL,
  old_value  TEXT,
  new_value  TEXT,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);