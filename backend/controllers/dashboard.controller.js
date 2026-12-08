
const db = require('../config/database');

// Numbers for the manager's dashboard.
// Students are counted for the current academic year.
exports.stats = async (req, res, next) => {
  try {
    // Find the current academic year.
    const year = await db.get(
      'SELECT id, name FROM academic_years WHERE is_current = 1'
    );

    // Helper: return a numeric COUNT result.
    const one = async (sql, ...params) => {
      const row = await db.get(sql, params);
      return Number(row?.n || 0);
    };

    let students;
    let perClass;

    if (year) {
      // Count students enrolled in the current academic year.
      const [total, active, classCounts] = await Promise.all([
        one(
          'SELECT COUNT(*) AS n FROM enrollments WHERE academic_year_id = ?',
          year.id
        ),
        one(
          `SELECT COUNT(*) AS n
           FROM enrollments e
           JOIN users u ON u.id = e.student_id
           WHERE e.academic_year_id = ? AND u.is_active = 1`,
          year.id
        ),
        db.all(
          `SELECT c.name, COUNT(e.student_id) AS count
           FROM classes c
           LEFT JOIN enrollments e
             ON e.class_id = c.id
             AND e.academic_year_id = ?
           GROUP BY c.id, c.name
           ORDER BY c.name`,
          [year.id]
        )
      ]);

      students = { total, active };
      perClass = classCounts;
    } else {
      // Fallback when no academic year is currently selected.
      const [total, active, classCounts] = await Promise.all([
        one('SELECT COUNT(*) AS n FROM students'),
        one(
          `SELECT COUNT(*) AS n
           FROM students s
           JOIN users u ON u.id = s.user_id
           WHERE u.is_active = 1`
        ),
        db.all(
          `SELECT c.name, COUNT(s.user_id) AS count
           FROM classes c
           LEFT JOIN students s ON s.class_id = c.id
           GROUP BY c.id, c.name
           ORDER BY c.name`
        )
      ]);

      students = { total, active };
      perClass = classCounts;
    }

    // Load the remaining dashboard statistics.
    const [teacherTotal, teacherActive, classes, subjects, assignments] =
      await Promise.all([
        one('SELECT COUNT(*) AS n FROM teachers'),
        one(
          `SELECT COUNT(*) AS n
           FROM teachers t
           JOIN users u ON u.id = t.user_id
           WHERE u.is_active = 1`
        ),
        one('SELECT COUNT(*) AS n FROM classes'),
        one('SELECT COUNT(*) AS n FROM subjects'),
        one('SELECT COUNT(*) AS n FROM assignments')
      ]);

    res.json({
      year: year ? year.name : null,
      students,
      teachers: {
        total: teacherTotal,
        active: teacherActive
      },
      classes,
      subjects,
      assignments,
      perClass
    });
  } catch (error) {
    next(error);
  }
};
