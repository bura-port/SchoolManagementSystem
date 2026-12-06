const db = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('./user.model');

exports.all = () => db.prepare(`
  SELECT u.id, u.login_id, u.is_active, t.full_name
  FROM teachers t JOIN users u ON u.id = t.user_id
  ORDER BY t.full_name
`).all();

exports.create = db.transaction((fullName) => {
  const loginId = User.nextLoginId('T');
  const hash = bcrypt.hashSync(User.defaultPassword(), 10);
  const result = db.prepare(
    "INSERT INTO users (login_id, password_hash, role, must_change_password) VALUES (?, ?, 'teacher', 1)"
  ).run(loginId, hash);
  db.prepare('INSERT INTO teachers (user_id, full_name) VALUES (?, ?)')
    .run(result.lastInsertRowid, fullName);
  return loginId;
});

exports.setActive = (id, active) => db.prepare(
  "UPDATE users SET is_active = ? WHERE id = ? AND role = 'teacher'"
).run(active ? 1 : 0, id);

// True if the teacher's name appears on any marks, history or attendance
exports.inUse = (id) => {
  const entered = db.prepare('SELECT COUNT(*) AS n FROM marks WHERE entered_by = ?').get(id).n;
  const logged = db.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE changed_by = ?').get(id).n;
  const attended = db.prepare('SELECT COUNT(*) AS n FROM attendance WHERE marked_by = ?').get(id).n;
  return entered + logged + attended > 0;
};

// Deletes the teacher and their class assignments
exports.remove = db.transaction((id) => {
  db.prepare('DELETE FROM assignments WHERE teacher_id = ?').run(id);
  db.prepare('DELETE FROM teachers WHERE user_id = ?').run(id);
  return db.prepare("DELETE FROM users WHERE id = ? AND role = 'teacher'").run(id).changes > 0;
});