
const db = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('./user.model');

// Get students registered in a particular academic year.
// Without yearId, return all students using their latest class.
exports.all = async (yearId) => {
  if (yearId) {
    return await db.all(`
      SELECT
        u.id,
        u.login_id,
        u.is_active,
        s.full_name,
        e.class_id,
        c.name AS class_name,
        (
          SELECT COUNT(*)
          FROM marks m
          WHERE m.student_id = u.id
        ) AS mark_count
      FROM enrollments e
      JOIN students s ON s.user_id = e.student_id
      JOIN users u ON u.id = s.user_id
      JOIN classes c ON c.id = e.class_id
      WHERE e.academic_year_id = ?
      ORDER BY c.name, s.full_name
    `, [yearId]);
  }

  return await db.all(`
    SELECT
      u.id,
      u.login_id,
      u.is_active,
      s.full_name,
      s.class_id,
      c.name AS class_name,
      (
        SELECT COUNT(*)
        FROM marks m
        WHERE m.student_id = u.id
      ) AS mark_count
    FROM students s
    JOIN users u ON u.id = s.user_id
    JOIN classes c ON c.id = s.class_id
    ORDER BY c.name, s.full_name
  `);
};

// Internal function: create a student using the supplied executor.
async function createWithExecutor(executor, fullName, classId) {
  const loginId = await User.nextLoginId('S', executor);

  const hash = await bcrypt.hash(
    User.defaultPassword(),
    10
  );

  const result = await executor.run(
    `INSERT INTO users
      (login_id, password_hash, role, must_change_password)
     VALUES (?, ?, 'student', 1)`,
    [loginId, hash]
  );

  const userId = result.insertId;

  const year = await executor.get(
    `SELECT id
     FROM academic_years
     WHERE is_current = 1
     LIMIT 1`
  );

  await executor.run(
    `INSERT INTO students
      (user_id, full_name, class_id, year_id)
     VALUES (?, ?, ?, ?)`,
    [userId, fullName, classId, year ? year.id : null]
  );

  if (year) {
    await executor.run(
      `INSERT INTO enrollments
        (student_id, academic_year_id, class_id)
       VALUES (?, ?, ?)`,
      [userId, year.id, classId]
    );
  }

  return loginId;
}

// Create a student.
// If an existing transaction is provided, use it.
// Otherwise, create a new transaction.
exports.create = async (fullName, classId, transaction = null) => {
  if (transaction) {
    return await createWithExecutor(
      transaction,
      fullName,
      classId
    );
  }

  return await db.transaction(async (tx) => {
    return await createWithExecutor(
      tx,
      fullName,
      classId
    );
  });
};

// Activate or deactivate a student account.
exports.setActive = async (id, active) => {
  return await db.run(
    `UPDATE users
     SET is_active = ?
     WHERE id = ? AND role = 'student'`,
    [active ? 1 : 0, id]
  );
};

// Move a student to another class in the specified academic year.
exports.moveClass = async (id, classId, yearId) => {
  return await db.transaction(async (tx) => {
    const student = await tx.get(
      `SELECT year_id
       FROM students
       WHERE user_id = ?`,
      [id]
    );

    if (!student) {
      return false;
    }

    const year = yearId || student.year_id;

    if (year) {
      await tx.run(
        `INSERT INTO enrollments
          (student_id, academic_year_id, class_id)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE
          class_id = VALUES(class_id)`,
        [id, year, classId]
      );
    }

    if (!year || Number(year) === Number(student.year_id)) {
      await tx.run(
        `UPDATE students
         SET class_id = ?
         WHERE user_id = ?`,
        [classId, id]
      );
    }

    return true;
  });
};

// Delete the student and related records.
exports.remove = async (id) => {
  return await db.transaction(async (tx) => {
    await tx.run(
      'DELETE FROM promotion_requests WHERE student_id = ?',
      [id]
    );

    await tx.run(
      'DELETE FROM enrollments WHERE student_id = ?',
      [id]
    );

    await tx.run(
      'DELETE FROM attendance WHERE student_id = ?',
      [id]
    );

    await tx.run(
      `DELETE FROM audit_log
       WHERE mark_id IN (
         SELECT id
         FROM marks
         WHERE student_id = ?
       )`,
      [id]
    );

    await tx.run(
      'DELETE FROM marks WHERE student_id = ?',
      [id]
    );

    await tx.run(
      'DELETE FROM students WHERE user_id = ?',
      [id]
    );

    const result = await tx.run(
      `DELETE FROM users
       WHERE id = ? AND role = 'student'`,
      [id]
    );

    return result.changes > 0;
  });
};
