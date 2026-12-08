
const db = require('../config/database');
const marks = require('../services/markService');

// Get assignment, current semester and selected mark component
async function context(req, res) {
  const assignment = await marks.getAssignment(
    req.session.user.id,
    Number(req.params.assignmentId)
  );

  if (!assignment) {
    res.status(404).json({ error: 'Class not found' });
    return null;
  }

  const semester = await marks.currentSemester();

  if (!semester) {
    res.status(409).json({
      error: 'No semester is open for marks. Ask management to set the current semester.'
    });
    return null;
  }

  const component = marks.componentOf(
    req.query.component ||
    (req.body && req.body.component)
  );

  return { assignment, semester, component };
}

// List classes and subjects assigned to the teacher
exports.classes = async (req, res) => {
  try {
    const semester = await marks.currentSemester();
    const sid = semester ? semester.id : 0;

    const count = (status) => `(
      SELECT COUNT(*)
      FROM marks m
      JOIN students st2 ON st2.user_id = m.student_id
      WHERE st2.class_id = a.class_id
        AND m.subject_id = a.subject_id
        AND m.semester_id = ?
        AND m.status = '${status}'
    )`;

    const assignments = await db.all(
      `SELECT
         a.id,
         c.name AS class_name,
         s.name AS subject_name,

         (
           SELECT COUNT(*)
           FROM enrollments e
           JOIN users u ON u.id = e.student_id
           JOIN semesters sem ON sem.id = ?
           WHERE e.class_id = a.class_id
             AND e.academic_year_id = sem.academic_year_id
             AND u.is_active = 1
         ) AS students,

         ${count('approved')} AS approved,
         ${count('submitted')} AS submitted,
         ${count('returned')} AS returned

       FROM assignments a
       JOIN classes c ON c.id = a.class_id
       JOIN subjects s ON s.id = a.subject_id
       WHERE a.teacher_id = ?
       ORDER BY c.name, s.name`,
      [
        sid,
        sid,
        sid,
        sid,
        req.session.user.id
      ]
    );

    res.json({
      semester: semester ? semester.label : null,
      assignments
    });
  } catch (error) {
    console.error('Teacher classes error:', error);
    res.status(500).json({
      error: 'Failed to load teacher classes'
    });
  }
};

// Get the marks sheet for an assignment
exports.sheet = async (req, res) => {
  try {
    const ctx = await context(req, res);

    if (!ctx) return;

    const students = await marks.sheet(
      ctx.assignment,
      ctx.semester.id,
      ctx.component
    );

    res.json({
      class_name: ctx.assignment.class_name,
      subject_name: ctx.assignment.subject_name,
      semester: ctx.semester.label,
      component: ctx.component,
      students
    });
  } catch (error) {
    console.error('Teacher marks sheet error:', error);
    res.status(500).json({
      error: 'Failed to load marks sheet'
    });
  }
};

// Save marks as drafts
exports.save = async (req, res) => {
  try {
    const ctx = await context(req, res);

    if (!ctx) return;

    const list = Array.isArray(req.body.entries)
      ? req.body.entries
      : [];

    const entries = [];

    for (const e of list) {
      if (
        e.score === null ||
        e.score === undefined ||
        e.score === ''
      ) {
        continue;
      }

      const studentId = Number(e.studentId);
      const score = Number(e.score);

      if (
        !Number.isInteger(studentId) ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100
      ) {
        return res.status(400).json({
          error: 'Every mark must be a number from 0 to 100'
        });
      }

      entries.push({
        studentId,
        score: Math.round(score * 100) / 100
      });
    }

    const saved = await marks.saveMarks(
      req.session.user.id,
      ctx.assignment,
      ctx.semester.id,
      ctx.component,
      entries
    );

    res.json({ saved });
  } catch (err) {
    if (err.code === 'MARK_LIMIT') {
      return res.status(400).json({
        error: err.message
      });
    }

    if (err.code === 'INVALID_MARK') {
      return res.status(400).json({
        error: err.message
      });
    }

    console.error('Save marks error:', err);
    res.status(500).json({
      error: 'Failed to save marks'
    });
  }
};

// Submit marks for management approval
exports.submit = async (req, res) => {
  try {
    const ctx = await context(req, res);

    if (!ctx) return;

    const result = await marks.submit(
      req.session.user.id,
      ctx.assignment,
      ctx.semester.id,
      ctx.component
    );

    if (result.error) {
      return res.status(400).json({
        error: result.error
      });
    }

    res.json({
      submitted: result.count
    });
  } catch (error) {
    console.error('Submit marks error:', error);
    res.status(500).json({
      error: 'Failed to submit marks'
    });
  }
};

// The teacher's submission history, filed under the class
// the student was in during that academic year
exports.submissions = async (req, res) => {
  try {
    const rows = await db.all(
      `SELECT
         y.name AS year_name,
         sem.id AS semester_id,
         sem.name AS semester_name,
         c.id AS class_id,
         c.name AS class_name,
         sub.name AS subject_name,
         m.component,
         st.full_name,
         u.login_id,
         m.score,
         m.status,
         m.return_note,
         m.updated_at

       FROM marks m
       JOIN students st ON st.user_id = m.student_id
       JOIN users u ON u.id = m.student_id
       JOIN semesters sem ON sem.id = m.semester_id
       JOIN academic_years y ON y.id = sem.academic_year_id

       LEFT JOIN enrollments e
         ON e.student_id = m.student_id
         AND e.academic_year_id = sem.academic_year_id

       JOIN classes c
         ON c.id = COALESCE(e.class_id, st.class_id)

       JOIN subjects sub ON sub.id = m.subject_id

       WHERE m.entered_by = ?
         AND m.status IN ('submitted', 'approved', 'returned')

       ORDER BY
         y.name DESC,
         sem.name,
         sub.name,
         m.component,
         st.full_name`,
      [req.session.user.id]
    );

    res.json(rows);
  } catch (error) {
    console.error('Teacher submissions error:', error);
    res.status(500).json({
      error: 'Failed to load submission history'
    });
  }
};
