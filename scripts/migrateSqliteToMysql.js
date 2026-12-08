// One-time copy of the old SQLite data into MySQL.
//
// IMPORTANT about IDs:
//   Rows keep their original internal numbers (users.id), so a student whose
//   login ID is S001 may have internal id 37. That is correct: the internal id
//   is only used to link tables, the login ID (S001) is what people see.
//   This script prints the mapping and checks row counts after copying.
require('dotenv').config();
const path = require('path');
const Database = require('better-sqlite3');
const db = require('../backend/config/database');

// In an order that respects the links between tables
const TABLES = [
  'academic_years', 'classes', 'subjects', 'users', 'teachers', 'semesters', 'students',
  'enrollments', 'assignments', 'marks', 'audit_log', 'promotion_requests',
  'applications', 'application_files', 'announcements', 'attendance',
  'timetable_periods', 'timetable_slots'
];

// Login ID prefixes that use the never-reused counter.
const PREFIXES = ['S', 'T'];

(async () => {
  const file = path.resolve(process.env.DB_FILE || './database/school.db');
  const source = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const existing = await db.get('SELECT COUNT(*) AS n FROM users');
    if (existing.n > 0) {
      console.log('The MySQL database already has accounts, so nothing was copied.');
      return;
    }

    // Table for never-reused login IDs (also created by the schema files).
    await db.exec(`
      CREATE TABLE IF NOT EXISTS id_counters (
        prefix VARCHAR(10) NOT NULL PRIMARY KEY,
        last_number INT NOT NULL DEFAULT 0
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const copied = {};

    await db.transaction(async (tx) => {
      await tx.exec('SET FOREIGN_KEY_CHECKS = 0');
      for (const table of TABLES) {
        const there = source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
        if (!there) {
          console.log(table + ': not in the old database, skipped');
          continue;
        }
        const rows = source.prepare('SELECT * FROM ' + table).all();
        const known = (await tx.all('SHOW COLUMNS FROM ' + table)).map(c => c.Field);

        for (const row of rows) {
          if (table === 'users') { row.active_session_id = null; row.last_seen = null; }
          const cols = Object.keys(row).filter(c => known.includes(c));
          await tx.run(
            'INSERT INTO ' + table + ' (' + cols.map(c => '`' + c + '`').join(', ') + ') VALUES (' + cols.map(() => '?').join(', ') + ')',
            cols.map(c => row[c])
          );
        }
        copied[table] = rows.length;
        console.log(table + ': ' + rows.length + ' row(s) copied');
      }

      // Start the never-reused login ID counters above every copied ID.
      const logins = await tx.all('SELECT login_id FROM users');
      for (const prefix of PREFIXES) {
        let highest = 0;
        for (const { login_id } of logins) {
          const id = String(login_id);
          const suffix = id.slice(prefix.length);
          if (id.startsWith(prefix) && /^\d+$/.test(suffix)) {
            highest = Math.max(highest, Number(suffix));
          }
        }
        await tx.run(
          `INSERT INTO id_counters (prefix, last_number) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE last_number = GREATEST(last_number, VALUES(last_number))`,
          [prefix, highest]
        );
      }

      await tx.exec('SET FOREIGN_KEY_CHECKS = 1');
    });

    // Verify: every copied table must have the same number of rows.
    let ok = true;
    for (const [table, n] of Object.entries(copied)) {
      const now = await db.get('SELECT COUNT(*) AS n FROM ' + table);
      if (Number(now.n) !== n) {
        ok = false;
        console.error('MISMATCH in ' + table + ': SQLite ' + n + ', MySQL ' + now.n);
      }
    }

    console.log('\nInternal id -> login ID (what people see):');
    const map = await db.all('SELECT id, login_id, role FROM users ORDER BY id');
    map.forEach(r => console.log('  ' + String(r.id).padStart(4) + '  ->  ' + r.login_id + '  (' + r.role + ')'));

    console.log(ok
      ? '\nDone. Your data is now in MySQL and all row counts match.'
      : '\nCopied, but some row counts differ - check the messages above.');
  } catch (err) {
    console.error('The copy failed and nothing was saved:', err.message);
    process.exitCode = 1;
  } finally {
    source.close();
    await db.close();
  }
})();
