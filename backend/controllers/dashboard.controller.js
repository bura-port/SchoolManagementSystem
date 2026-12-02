const db = require('../config/database');

// Numbers for the manager's dashboard. Students are counted for the current academic year.
exports.stats = (req, res) => {
  const year = db.prepare('SELECT id, name FROM academic_years WHERE is_current = 1').get();
  const one = (sql, ...params) => db.prepare(sql).get(...params).n;

  const students = year
    ? {
        total: one('SELECT COUNT(*) AS n FROM enrollments WHERE academic_year_id = ?', year.id),
        active: one(
          `SELECT COUNT(*) AS n FROM enrollments e JOIN users u ON u.id = e.student_id
           WHERE e.academic_year_id = ? AND u.is_active = 1`, year.id)
      }
    : {
        total: one('SELECT COUNT(*) AS n FROM students'),
        active: one('SELECT COUNT(*) AS n FROM students s JOIN users u ON u.id = s.user_id WHERE u.is_active = 1')
      };

  const perClass = year
    ? db.prepare(`
        SELECT c.name, COUNT(e.student_id) AS count
        FROM classes c LEFT JOIN enrollments e ON e.class_id = c.id AND e.academic_year_id = ?
        GROUP BY c.id
      `).all(year.id)
    : db.prepare(`
        SELECT c.name, COUNT(s.user_id) AS count
        FROM classes c LEFT JOIN students s ON s.class_id = c.id
        GROUP BY c.id
      `).all();

  res.json({
    year: year ? year.name : null,
    students,
    teachers: {
      total: one('SELECT COUNT(*) AS n FROM teachers'),
      active: one('SELECT COUNT(*) AS n FROM teachers t JOIN users u ON u.id = t.user_id WHERE u.is_active = 1')
    },
    classes: one('SELECT COUNT(*) AS n FROM classes'),
    subjects: one('SELECT COUNT(*) AS n FROM subjects'),
    assignments: one('SELECT COUNT(*) AS n FROM assignments'),
    perClass
  });
};