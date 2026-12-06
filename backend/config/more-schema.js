const db = require('./database');

// 1) Announcements can also be public (welcome page) or for new applicants.
//    The old table only allowed three choices, so it is rebuilt once. No announcement is lost.
const announcementTable = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'announcements'")
  .get();
if (announcementTable && !announcementTable.sql.includes("'public'")) {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE announcements_new (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        title      TEXT NOT NULL,
        body       TEXT NOT NULL,
        audience   TEXT NOT NULL DEFAULT 'all'
                   CHECK (audience IN ('all', 'teachers', 'students', 'public', 'applicants')),
        created_by INTEGER NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO announcements_new (id, title, body, audience, created_by, created_at)
        SELECT id, title, body, audience, created_by, created_at FROM announcements;
      DROP TABLE announcements;
      ALTER TABLE announcements_new RENAME TO announcements;
    `);
  })();
}

// 2) Login attempt limit
db.exec(`
  CREATE TABLE IF NOT EXISTS login_failures (
    key          TEXT PRIMARY KEY,
    label        TEXT NOT NULL,
    count        INTEGER NOT NULL,
    window_start INTEGER NOT NULL,
    locked_until INTEGER
  )
`);

// 3) Timetable (used in Part 2)
db.exec(`
  CREATE TABLE IF NOT EXISTS timetable_periods (
    period INTEGER PRIMARY KEY,
    label  TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS timetable_slots (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id   INTEGER NOT NULL REFERENCES classes(id),
    day        INTEGER NOT NULL CHECK (day BETWEEN 1 AND 6),
    period     INTEGER NOT NULL CHECK (period BETWEEN 1 AND 10),
    subject_id INTEGER NOT NULL REFERENCES subjects(id),
    UNIQUE (class_id, day, period)
  );
`);

module.exports = db;