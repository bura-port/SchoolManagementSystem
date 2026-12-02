const db = require('../config/database');
const bcrypt = require('bcryptjs');

// Gives the lowest free ID for a prefix: S001, S002, ...
// If a student was deleted, the next student takes that ID.
exports.nextLoginId = (prefix) => {
  const rows = db.prepare('SELECT login_id FROM users WHERE login_id GLOB ?')
    .all(prefix + '[0-9]*');
  const used = new Set(rows.map(r => parseInt(r.login_id.slice(prefix.length), 10)));
  let n = 1;
  while (used.has(n)) n++;
  return prefix + String(n).padStart(3, '0');
};

exports.defaultPassword = () => {
  const p = process.env.DEFAULT_PASSWORD;
  if (!p || p.length < 8) throw new Error('DEFAULT_PASSWORD is missing in the .env file');
  return p;
};

// Sets a teacher or student back to the default password, forces a change
// and signs out any device that is logged in with the account
exports.resetToDefault = (id) => db.prepare(
  `UPDATE users
   SET password_hash = ?, must_change_password = 1, active_session_id = NULL, last_seen = NULL
   WHERE id = ? AND role IN ('teacher', 'student')`
).run(bcrypt.hashSync(exports.defaultPassword(), 10), id).changes > 0;