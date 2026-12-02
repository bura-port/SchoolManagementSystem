const db = require('../config/database');

exports.all = () => db.prepare(`
  SELECT a.id, a.teacher_id, t.full_name AS teacher_name,
         a.class_id, c.name AS class_name,
         a.subject_id, s.name AS subject_name
  FROM assignments a
  JOIN teachers t ON t.user_id = a.teacher_id
  JOIN classes c ON c.id = a.class_id
  JOIN subjects s ON s.id = a.subject_id
  ORDER BY c.name, s.name
`).all();

exports.create = (teacherId, classId, subjectId) => db.prepare(
  'INSERT INTO assignments (teacher_id, class_id, subject_id) VALUES (?, ?, ?)'
).run(teacherId, classId, subjectId);

exports.remove = (id) => db.prepare('DELETE FROM assignments WHERE id = ?').run(id);