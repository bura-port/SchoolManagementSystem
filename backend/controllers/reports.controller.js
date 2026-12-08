
const db = require('../config/database');
const ranks = require('../services/rankService');

// Every student, with the class they were in each academic year
exports.allStudents = async (req, res, next) => {
  try {
    const enrolled = await db.all(`
      SELECT
        y.id AS year_id,
        y.name AS year_name,
        c.id AS class_id,
        c.name AS class_name,
        st.full_name,
        u.login_id,
        u.is_active
      FROM enrollments e
      JOIN academic_years y ON y.id = e.academic_year_id
      JOIN classes c ON c.id = e.class_id
      JOIN students st ON st.user_id = e.student_id
      JOIN users u ON u.id = st.user_id
      ORDER BY y.name DESC, c.name, st.full_name
    `);

    const unplaced = await db.all(`
      SELECT
        NULL AS year_id,
        'No academic year yet' AS year_name,
        c.id AS class_id,
        c.name AS class_name,
        st.full_name,
        u.login_id,
        u.is_active
      FROM students st
      JOIN users u ON u.id = st.user_id
      JOIN classes c ON c.id = st.class_id
      WHERE NOT EXISTS (
        SELECT 1
        FROM enrollments e
        WHERE e.student_id = st.user_id
      )
      ORDER BY c.name, st.full_name
    `);

    return res.json(enrolled.concat(unplaced));
  } catch (error) {
    next(error);
  }
};

// Class ranking for one semester, plus the top 3
// and the academic year's top 3
exports.rank = async (req, res, next) => {
  try {
    const semesterId = Number(req.query.semesterId);
    const classId = Number(req.query.classId);

    if (
      !Number.isInteger(semesterId) ||
      semesterId <= 0 ||
      !Number.isInteger(classId) ||
      classId <= 0
    ) {
      return res.status(400).json({
        error: 'Choose a semester and a class'
      });
    }

    const cls = await db.get(
      'SELECT id, name FROM classes WHERE id = ?',
      [classId]
    );

    if (!cls) {
      return res.status(400).json({
        error: 'Choose a semester and a class'
      });
    }

    const result = await ranks.semesterRanking(classId, semesterId);

    if (!result) {
      return res.status(400).json({
        error: 'Choose a semester and a class'
      });
    }

    const year = await db.get(
      'SELECT id, name FROM academic_years WHERE id = ?',
      [result.semester.academic_year_id]
    );

    if (!year) {
      return res.status(404).json({
        error: 'Academic year not found.'
      });
    }

    const yearly = await ranks.yearRanking(classId, year.id);

    return res.json({
      class: cls,
      yearName: year.name,
      semester: {
        id: result.semester.id,
        name: result.semester.name
      },
      subjects: result.subjects,
      ranked: result.ranked,
      waiting: result.waiting,
      top3: result.ranked.filter(r => r.rank <= 3),
      year: {
        available: yearly.available,
        reason: yearly.reason,
        semesters: yearly.semesters.map(s => s.name),
        ranked: yearly.ranked,
        top3: yearly.ranked.filter(r => r.rank <= 3)
      }
    });
  } catch (error) {
    next(error);
  }
};
