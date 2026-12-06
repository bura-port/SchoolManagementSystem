require('dotenv').config();
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dbFile = path.resolve(process.env.DB_FILE || './database/school.db');
const db = new Database(dbFile);
db.pragma('foreign_keys = ON');

// Build any missing tables from schema.sql
const schema = fs.readFileSync(
  path.join(__dirname, '..', '..', 'database', 'schema.sql'),
  'utf8'
);
db.exec(schema);

// Adds a column to an existing table if it is missing. Returns true when it was added.
function addColumn(table, name, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (columns.some(c => c.name === name)) return false;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  return true;
}

addColumn('users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
addColumn('users', 'active_session_id', 'TEXT');
addColumn('users', 'last_seen', 'TEXT');

// The latest academic year each student is registered for
if (addColumn('students', 'year_id', 'INTEGER REFERENCES academic_years(id)')) {
  db.exec('UPDATE students SET year_id = (SELECT id FROM academic_years WHERE is_current = 1)');
}

// Requests from students to join a class in a new academic year
db.exec(`
  CREATE TABLE IF NOT EXISTS promotion_requests (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id       INTEGER NOT NULL REFERENCES students(user_id),
    from_class_id    INTEGER NOT NULL REFERENCES classes(id),
    to_class_id      INTEGER NOT NULL REFERENCES classes(id),
    academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
    status           TEXT    NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'approved', 'rejected')),
    note             TEXT,
    created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
    decided_at       TEXT,
    UNIQUE (student_id, academic_year_id)
  )
`);

// Which class each student was in, for each academic year
db.exec(`
  CREATE TABLE IF NOT EXISTS enrollments (
    student_id       INTEGER NOT NULL REFERENCES students(user_id),
    academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
    class_id         INTEGER NOT NULL REFERENCES classes(id),
    PRIMARY KEY (student_id, academic_year_id)
  )
`);
db.exec(`
  INSERT OR IGNORE INTO enrollments (student_id, academic_year_id, class_id)
  SELECT user_id, year_id, class_id FROM students WHERE year_id IS NOT NULL
`);

// Marks have three parts per subject: assignment, mid-exam and final exam.
// Older marks (one score per subject) become the "final" part. Nothing is lost.
const markColumns = db.prepare('PRAGMA table_info(marks)').all();
if (!markColumns.some(c => c.name === 'component')) {
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE marks_new (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id  INTEGER NOT NULL REFERENCES students(user_id),
        subject_id  INTEGER NOT NULL REFERENCES subjects(id),
        semester_id INTEGER NOT NULL REFERENCES semesters(id),
        component   TEXT    NOT NULL DEFAULT 'final'
                    CHECK (component IN ('assignment', 'mid', 'final')),
        score       REAL    NOT NULL CHECK (score >= 0 AND score <= 100),
        status      TEXT    NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'submitted', 'approved', 'returned')),
        entered_by  INTEGER NOT NULL REFERENCES users(id),
        return_note TEXT,
        updated_at  TEXT    NOT NULL DEFAULT (datetime('now')),
        UNIQUE (student_id, subject_id, semester_id, component)
      );
      INSERT INTO marks_new (id, student_id, subject_id, semester_id, component, score, status, entered_by, return_note, updated_at)
        SELECT id, student_id, subject_id, semester_id, 'final', score, status, entered_by, return_note, updated_at
        FROM marks;
      DROP TABLE marks;
      ALTER TABLE marks_new RENAME TO marks;
    `);
  })();
  db.pragma('foreign_keys = ON');
}

// ---------- New applicants (the public application form) ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name         TEXT NOT NULL,
    elementary_school TEXT NOT NULL,
    zone              TEXT NOT NULL,
    woreda            TEXT NOT NULL,
    kebele            TEXT NOT NULL,
    phone             TEXT NOT NULL,
    phone2            TEXT,
    created_at        TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS application_files (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL REFERENCES applications(id),
    kind           TEXT NOT NULL
                   CHECK (kind IN ('grade8_certificate', 'grade6_certificate', 'transcript')),
    original_name  TEXT NOT NULL,
    mime           TEXT NOT NULL,
    size           INTEGER NOT NULL,
    data           BLOB NOT NULL
  );
`);

// ---------- Announcements ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS announcements (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL,
    audience   TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'teachers', 'students')),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

// ---------- Attendance (used in Part 2) ----------
db.exec(`
  CREATE TABLE IF NOT EXISTS attendance (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(user_id),
    subject_id INTEGER NOT NULL REFERENCES subjects(id),
    class_id   INTEGER NOT NULL REFERENCES classes(id),
    date       TEXT NOT NULL,
    status     TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
    marked_by  INTEGER NOT NULL REFERENCES users(id),
    UNIQUE (student_id, subject_id, date)
  )
`);

module.exports = db;