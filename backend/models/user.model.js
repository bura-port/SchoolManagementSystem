
const db = require('../config/database');
const bcrypt = require('bcryptjs');

// Gives the next login ID for a prefix: S001, S002, T001, T002...
//
// - Numbers are NEVER reused. A counter row per prefix lives in the
//   id_counters table, so deleting S002 does not let a new student
//   become S002 again (old reports and audit records stay unambiguous).
// - Two people registering at the same moment cannot get the same number:
//   the counter row is locked with FOR UPDATE until the transaction ends.
// - Pass a transaction as `executor` to share it (imports do this).
//   Without one, a short transaction is created here.
exports.nextLoginId = async (prefix, executor = db) => {
  if (executor === db) {
    return await db.transaction((tx) => exports.nextLoginId(prefix, tx));
  }

  // Lock the counter row first. (Doing INSERT IGNORE first would let two
  // requests share-lock the row and then deadlock when both upgrade.)
  // The S and T rows are created at startup, so the insert below is only
  // a fallback.
  let counter = await executor.get(
    'SELECT last_number FROM id_counters WHERE prefix = ? FOR UPDATE',
    [prefix]
  );

  if (!counter) {
    await executor.run(
      'INSERT IGNORE INTO id_counters (prefix, last_number) VALUES (?, 0)',
      [prefix]
    );

    counter = await executor.get(
      'SELECT last_number FROM id_counters WHERE prefix = ? FOR UPDATE',
      [prefix]
    );
  }

  // Safety net: never go below the highest number already in users.
  const rows = await executor.all(
    'SELECT login_id FROM users WHERE login_id LIKE ?',
    [prefix + '%']
  );

  let highest = Number(counter.last_number) || 0;

  for (const row of rows) {
    const loginId = String(row.login_id);
    const suffix = loginId.slice(prefix.length);

    if (loginId.startsWith(prefix) && /^\d+$/.test(suffix)) {
      highest = Math.max(highest, Number(suffix));
    }
  }

  const next = highest + 1;

  await executor.run(
    'UPDATE id_counters SET last_number = ? WHERE prefix = ?',
    [next, prefix]
  );

  return prefix + String(next).padStart(3, '0');
};

// Get the default password from .env
exports.defaultPassword = () => {
  const password = process.env.DEFAULT_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error(
      'DEFAULT_PASSWORD is missing in the .env file'
    );
  }

  return password;
};

// Reset a teacher or student to the default password.
// Forces a password change and signs out active sessions.
exports.resetToDefault = async (id) => {
  const hash = await bcrypt.hash(
    exports.defaultPassword(),
    10
  );

  const result = await db.run(
    `UPDATE users
     SET password_hash = ?,
         must_change_password = 1,
         active_session_id = NULL,
         last_seen = NULL
     WHERE id = ?
       AND role IN ('teacher', 'student')`,
    [hash, id]
  );

  return result.changes > 0;
};
