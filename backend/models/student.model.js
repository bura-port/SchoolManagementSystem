const db = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('./user.model');

// With a yearId: only the students registered in that academic year, with their class that year.
// Without it: every student with their latest class.
exports.all = (yearId) => {
  if (yearId) {
    return db.prepare(`
      SELECT u.id, u.login_id, u.is_active, s.full_name, e.class_id, c.name AS class_name,
             (SELECT COUNT(*) FROM marks m WHERE m.student_id = u.id) AS mark_count
      FROM enrollments e
      JOIN students s ON s.user_id = e.student_id
      JOIN users u ON u.id = s.user_id
      JOIN classes c ON c.id = e.class_id
      WHERE e.academic_year_id = ?
      ORDER BY c.name, s.full_name
    `).all(yearId);
  }
  return db.prepare(`
    SELECT u.id, u.login_id, u.is_active, s.full_name, s.class_id, c.name AS class_name,
           (SELECT COUNT(*) FROM marks m WHERE m.student_id = u.id) AS mark_count
    FROM students s
    JOIN users u ON u.id = s.user_id
    JOIN classes c ON c.id = s.class_id
    ORDER BY c.name, s.full_name
  `).all();
};

// New students are registered in the current academic year
exports.create = db.transaction((fullName, classId) => {
  const loginId = User.nextLoginId('S');
  const hash = bcrypt.hashSync(User.defaultPassword(), 10);
  const result = db.prepare(
    "INSERT INTO users (login_id, password_hash, role, must_change_password) VALUES (?, ?, 'student', 1)"
  ).run(loginId, hash);
  const userId = result.lastInsertRowid;
  const year = db.prepare('SELECT id FROM academic_years WHERE is_current = 1').get();

  db.prepare('INSERT INTO students (user_id, full_name, class_id, year_id) VALUES (?, ?, ?, ?)')
    .run(userId, fullName, classId, year ? year.id : null);
  if (year) {
    db.prepare('INSERT INTO enrollments (student_id, academic_year_id, class_id) VALUES (?, ?, ?)')
      .run(userId, year.id, classId);
  }
  return loginId;
});

exports.setActive = (id, active) => db.prepare(
  "UPDATE users SET is_active = ? WHERE id = ? AND role = 'student'"
).run(active ? 1 : 0, id);

// Moves a student to another class in the given academic year (or their latest year)
exports.moveClass = db.transaction((id, classId, yearId) => {
  const s = db.prepare('SELECT year_id FROM students WHERE user_id = ?').get(id);
  if (!s) return false;
  const year = yearId || s.year_id;
  if (year) {
    db.prepare(`
      INSERT INTO enrollments (student_id, academic_year_id, class_id) VALUES (?, ?, ?)
      ON CONFLICT(student_id, academic_year_id) DO UPDATE SET class_id = excluded.class_id
    `).run(id, year, classId);
  }
  if (!year || year === s.year_id) {
    db.prepare('UPDATE students SET class_id = ? WHERE user_id = ?').run(classId, id);
  }
  return true;
});

// Deletes the student, their requests, enrollments, attendance, marks and the history of those marks
exports.remove = db.transaction((id) => {
  db.prepare('DELETE FROM promotion_requests WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM enrollments WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM attendance WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM audit_log WHERE mark_id IN (SELECT id FROM marks WHERE student_id = ?)').run(id);
  db.prepare('DELETE FROM marks WHERE student_id = ?').run(id);
  db.prepare('DELETE FROM students WHERE user_id = ?').run(id);
  return db.prepare("DELETE FROM users WHERE id = ? AND role = 'student'").run(id).changes > 0;
});