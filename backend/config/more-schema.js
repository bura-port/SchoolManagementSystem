const db = require('./database');

// ------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------

async function tableExists(table) {
  const row = await db.get(
    `SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [table]
  );
  return !!row;
}

async function columnExists(table, column) {
  const row = await db.get(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return !!row;
}

// Adds a foreign key only if it is missing AND the data allows it.
async function addForeignKey(table, column, refTable, refColumn) {
  const existing = await db.get(
    `SELECT 1 AS ok
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ? AND COLUMN_NAME = ?
       AND REFERENCED_TABLE_NAME = ?`,
    [table, column, refTable]
  );
  if (existing) return;

  const orphans = await db.get(
    `SELECT COUNT(*) AS n
     FROM \`${table}\` t
     LEFT JOIN \`${refTable}\` r ON r.\`${refColumn}\` = t.\`${column}\`
     WHERE t.\`${column}\` IS NOT NULL AND r.\`${refColumn}\` IS NULL`
  );

  if (orphans.n > 0) {
    console.warn(
      `Skipped foreign key ${table}.${column} -> ${refTable}.${refColumn}: ` +
      `${orphans.n} row(s) point to a missing record. Fix them and restart.`
    );
    return;
  }

  await db.exec(
    `ALTER TABLE \`${table}\`
     ADD CONSTRAINT \`fk_${table}_${column}\`
     FOREIGN KEY (\`${column}\`) REFERENCES \`${refTable}\`(\`${refColumn}\`)`
  );
}

// ------------------------------------------------------------------
// Main
// ------------------------------------------------------------------

async function initializeMoreSchema() {

  // 0. LOGIN ID COUNTERS (used by User.nextLoginId)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS id_counters (
      prefix VARCHAR(10) NOT NULL PRIMARY KEY,
      last_number INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // Make sure the rows exist so issuing an ID only needs a row lock.
  await db.exec(
    "INSERT IGNORE INTO id_counters (prefix, last_number) VALUES ('S', 0), ('T', 0)"
  );

  // 1. ANNOUNCEMENTS  (same definition as schema.mysql.sql)
  if (!(await tableExists('announcements'))) {
    await db.exec(`
      CREATE TABLE announcements (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        audience ENUM('all','teachers','students','public','applicants')
          NOT NULL DEFAULT 'all',
        created_by INT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  } else {
    // Remove old audience CHECK constraints if present.
    const constraints = await db.all(`
      SELECT tc.CONSTRAINT_NAME, cc.CHECK_CLAUSE
      FROM information_schema.TABLE_CONSTRAINTS tc
      JOIN information_schema.CHECK_CONSTRAINTS cc
        ON tc.CONSTRAINT_SCHEMA = cc.CONSTRAINT_SCHEMA
       AND tc.CONSTRAINT_NAME = cc.CONSTRAINT_NAME
      WHERE tc.TABLE_SCHEMA = DATABASE()
        AND tc.TABLE_NAME = 'announcements'
        AND tc.CONSTRAINT_TYPE = 'CHECK'
    `);

    for (const constraint of constraints) {
      if (/audience/i.test(constraint.CHECK_CLAUSE)) {
        const name = constraint.CONSTRAINT_NAME.replace(/`/g, '``');
        await db.exec(`ALTER TABLE announcements DROP CHECK \`${name}\``);
      }
    }

    // Make the column the same ENUM as schema.mysql.sql.
    await db.exec(`
      UPDATE announcements SET audience = 'all'
      WHERE audience NOT IN ('all','teachers','students','public','applicants')
    `);
    await db.exec(`
      ALTER TABLE announcements
      MODIFY COLUMN audience
        ENUM('all','teachers','students','public','applicants')
        NOT NULL DEFAULT 'all'
    `);
    await db.exec(`
      ALTER TABLE announcements
      MODIFY COLUMN title VARCHAR(255) NOT NULL
    `);
    await addForeignKey('announcements', 'created_by', 'users', 'id');
  }

  // 2. LOGIN FAILURES  (loginLimiter.js uses fail_key and fails)
  if (!(await tableExists('login_failures'))) {
    await db.exec(`
      CREATE TABLE login_failures (
        fail_key VARCHAR(255) NOT NULL PRIMARY KEY,
        label VARCHAR(255) NOT NULL,
        fails INT NOT NULL DEFAULT 0,
        window_start BIGINT NOT NULL,
        locked_until BIGINT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  } else {
    // Repair tables created by the old version of this file.
    if (await columnExists('login_failures', 'key')) {
      await db.exec(
        'ALTER TABLE login_failures ' +
        'CHANGE COLUMN `key` fail_key VARCHAR(255) NOT NULL'
      );
    }
    if (await columnExists('login_failures', 'count')) {
      await db.exec(
        'ALTER TABLE login_failures ' +
        'CHANGE COLUMN `count` fails INT NOT NULL DEFAULT 0'
      );
    }
  }

  // 3. TIMETABLE PERIODS
  await db.exec(`
    CREATE TABLE IF NOT EXISTS timetable_periods (
      period INT NOT NULL PRIMARY KEY,
      label VARCHAR(100) NOT NULL DEFAULT ''
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // 4. TIMETABLE SLOTS  (with the foreign keys the main schema has)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS timetable_slots (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      class_id INT NOT NULL,
      day INT NOT NULL,
      period INT NOT NULL,
      subject_id INT NOT NULL,
      UNIQUE KEY uq_slots (class_id, day, period),
      CONSTRAINT chk_slot_day CHECK (day BETWEEN 1 AND 6),
      CONSTRAINT chk_slot_period CHECK (period BETWEEN 1 AND 10),
      FOREIGN KEY (class_id) REFERENCES classes(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await addForeignKey('timetable_slots', 'class_id', 'classes', 'id');
  await addForeignKey('timetable_slots', 'subject_id', 'subjects', 'id');

  // 4b. STUDENT DOCUMENTS (past-year certificates and transcripts)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS student_documents (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      academic_year_id INT NULL,
      class_id INT NULL,
      kind VARCHAR(40) NOT NULL,
      original_name VARCHAR(100) NOT NULL,
      mime VARCHAR(50) NOT NULL,
      size INT NOT NULL,
      data LONGBLOB NOT NULL,
      uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_sd_student (student_id, kind),
      KEY idx_sd_group (academic_year_id, class_id),
      CONSTRAINT fk_sd_student FOREIGN KEY (student_id)
        REFERENCES students(user_id) ON DELETE CASCADE,
      CONSTRAINT fk_sd_year FOREIGN KEY (academic_year_id)
        REFERENCES academic_years(id) ON DELETE SET NULL,
      CONSTRAINT fk_sd_class FOREIGN KEY (class_id)
        REFERENCES classes(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // 5. VIEWS: make the two kinds of student number obvious.
  //    internal_id = users.id (e.g. 37), student_code = login ID (e.g. S001)
  try {
    await db.exec(`
      CREATE OR REPLACE VIEW v_students AS
      SELECT u.id AS internal_id, u.login_id AS student_code,
             s.full_name, c.name AS class_name, u.is_active
      FROM students s
      JOIN users u ON u.id = s.user_id
      JOIN classes c ON c.id = s.class_id
    `);
    await db.exec(`
      CREATE OR REPLACE VIEW v_teachers AS
      SELECT u.id AS internal_id, u.login_id AS teacher_code,
             t.full_name, u.is_active
      FROM teachers t
      JOIN users u ON u.id = t.user_id
    `);
  } catch (err) {
    // Views are only a convenience; never stop the server for them.
    console.warn('Could not create the v_students / v_teachers views:', err.message);
  }

  console.log('Additional MySQL schema initialized.');
}

module.exports = initializeMoreSchema;
