
const db = require('../config/database');

// Get all assignments with teacher, class, and subject names
exports.all = async () => {
  return await db.all(`
    SELECT
      a.id,
      a.teacher_id,
      t.full_name AS teacher_name,
      a.class_id,
      c.name AS class_name,
      a.subject_id,
      s.name AS subject_name
    FROM assignments a
    JOIN teachers t ON t.user_id = a.teacher_id
    JOIN classes c ON c.id = a.class_id
    JOIN subjects s ON s.id = a.subject_id
    ORDER BY c.name, s.name
  `);
};

// Create a new assignment
exports.create = async (teacherId, classId, subjectId) => {
  return await db.run(
    `INSERT INTO assignments
      (teacher_id, class_id, subject_id)
     VALUES (?, ?, ?)`,
    [teacherId, classId, subjectId]
  );
};

// Delete an assignment
exports.remove = async (id) => {
  return await db.run(
    'DELETE FROM assignments WHERE id = ?',
    [id]
  );
};
