
const db = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('./user.model');

// Get all teachers.
exports.all = async () => {
  return await db.all(`
    SELECT u.id, u.login_id, u.is_active, t.full_name
    FROM teachers t
    JOIN users u ON u.id = t.user_id
    ORDER BY t.full_name
  `);
};

// Create a teacher and their user account.
exports.create = async (fullName) => {
  return await db.transaction(async (tx) => {
    const loginId = await User.nextLoginId('T', tx);

    const hash = await bcrypt.hash(
      User.defaultPassword(),
      10
    );

    const result = await tx.run(
      `INSERT INTO users
        (login_id, password_hash, role, must_change_password)
       VALUES (?, ?, 'teacher', 1)`,
      [loginId, hash]
    );

    await tx.run(
      `INSERT INTO teachers (user_id, full_name)
       VALUES (?, ?)`,
      [result.insertId, fullName]
    );

    return loginId;
  });
};

// Activate or deactivate a teacher.
exports.setActive = async (id, active) => {
  return await db.run(
    `UPDATE users
     SET is_active = ?
     WHERE id = ? AND role = 'teacher'`,
    [active ? 1 : 0, id]
  );
};

// Check whether the teacher is referenced in marks,
// audit history, or attendance records.
exports.inUse = async (id) => {
  const entered = await db.get(
    'SELECT COUNT(*) AS n FROM marks WHERE entered_by = ?',
    [id]
  );

  const logged = await db.get(
    'SELECT COUNT(*) AS n FROM audit_log WHERE changed_by = ?',
    [id]
  );

  const attended = await db.get(
    'SELECT COUNT(*) AS n FROM attendance WHERE marked_by = ?',
    [id]
  );

  return (
    Number(entered.n) +
    Number(logged.n) +
    Number(attended.n)
  ) > 0;
};

// Delete a teacher and their class assignments.
exports.remove = async (id) => {
  return await db.transaction(async (tx) => {
    await tx.run(
      'DELETE FROM assignments WHERE teacher_id = ?',
      [id]
    );

    await tx.run(
      'DELETE FROM teachers WHERE user_id = ?',
      [id]
    );

    const result = await tx.run(
      `DELETE FROM users
       WHERE id = ? AND role = 'teacher'`,
      [id]
    );

    return result.changes > 0;
  });
};
