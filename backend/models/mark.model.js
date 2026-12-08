
const db = require('../config/database');

const COMPONENTS = ['assignment', 'mid', 'final'];

const markModel = {
  // Get a student's marks for a semester.
  async findByStudentAndTerm(studentId, semesterId) {
    const rows = await db.all(
      `SELECT
         m.student_id,
         m.subject_id,
         s.name AS subject_name,
         m.semester_id,

         MAX(CASE
           WHEN m.component = 'assignment'
           AND m.status = 'approved'
           THEN m.score
         END) AS assignment_score,

         MAX(CASE
           WHEN m.component = 'mid'
           AND m.status = 'approved'
           THEN m.score
         END) AS mid_score,

         MAX(CASE
           WHEN m.component = 'final'
           AND m.status = 'approved'
           THEN m.score
         END) AS final_score,

         COUNT(DISTINCT CASE
           WHEN m.status = 'approved'
           THEN m.component
         END) AS approved_components,

         MAX(m.updated_at) AS updated_at

       FROM marks m
       JOIN subjects s ON s.id = m.subject_id

       WHERE m.student_id = ?
         AND m.semester_id = ?

       GROUP BY
         m.student_id,
         m.subject_id,
         s.name,
         m.semester_id

       ORDER BY s.name ASC`,
      [studentId, semesterId]
    );

    return rows.map(row => {
      const complete = Number(row.approved_components) === 3;

      const total = complete
        ? Number(row.assignment_score) +
          Number(row.mid_score) +
          Number(row.final_score)
        : null;

      return {
        ...row,
        assignment_score:
          row.assignment_score === null
            ? null
            : Number(row.assignment_score),
        mid_score:
          row.mid_score === null
            ? null
            : Number(row.mid_score),
        final_score:
          row.final_score === null
            ? null
            : Number(row.final_score),
        complete,
        total
      };
    });
  },

  // Get marks for students in a class and semester.
  async findByClassSubjectAndTerm(classId, subjectId, semesterId) {
    return await db.all(
      `SELECT
         st.user_id AS student_id,
         st.full_name,
         u.login_id,
         m.id AS mark_id,
         m.component,
         m.score,
         m.status,
         m.updated_at

       FROM semesters sem

       JOIN enrollments e
         ON e.academic_year_id = sem.academic_year_id
        AND e.class_id = ?

       JOIN students st
         ON st.user_id = e.student_id

       JOIN users u
         ON u.id = st.user_id

       LEFT JOIN marks m
         ON m.student_id = st.user_id
        AND m.subject_id = ?
        AND m.semester_id = ?

       WHERE sem.id = ?
         AND u.is_active = 1

       ORDER BY st.full_name ASC, m.component ASC`,
      [classId, subjectId, semesterId, semesterId]
    );
  },

  // Get all marks for management monitoring.
  async findAllForMonitor(semesterId = null) {
    const params = [];
    let semesterCondition = '';

    if (semesterId !== null) {
      semesterCondition = 'WHERE m.semester_id = ?';
      params.push(semesterId);
    }

    return await db.all(
      `SELECT
         m.id,
         m.student_id,
         st.full_name AS student_name,
         u.login_id,
         c.name AS class_name,
         m.subject_id,
         s.name AS subject_name,
         m.semester_id,
         sem.name AS semester_name,
         m.component,
         m.score,
         m.status,
         m.entered_by,
         m.updated_at

       FROM marks m

       JOIN students st
         ON st.user_id = m.student_id

       JOIN users u
         ON u.id = st.user_id

       LEFT JOIN classes c
         ON c.id = st.class_id

       JOIN subjects s
         ON s.id = m.subject_id

       JOIN semesters sem
         ON sem.id = m.semester_id

       ${semesterCondition}

       ORDER BY
         sem.id DESC,
         c.name ASC,
         st.full_name ASC,
         s.name ASC,
         m.component ASC`,
      params
    );
  },

  // Insert or update one component.
  async upsert({
    studentId,
    subjectId,
    semesterId,
    component = 'assignment',
    score,
    enteredBy
  }) {
    if (!COMPONENTS.includes(component)) {
      throw new Error('Invalid mark component');
    }

    if (enteredBy === undefined || enteredBy === null) {
      throw new Error('enteredBy is required');
    }

    if (!Number.isFinite(Number(score)) ||
        Number(score) < 0 ||
        Number(score) > 100) {
      throw new Error('Score must be between 0 and 100');
    }

    await db.run(
      `INSERT INTO marks
         (
           student_id,
           subject_id,
           semester_id,
           component,
           score,
           status,
           entered_by
         )
       VALUES (?, ?, ?, ?, ?, 'draft', ?)

       ON DUPLICATE KEY UPDATE
         score = VALUES(score),
         status = 'draft',
         entered_by = VALUES(entered_by),
         return_note = NULL,
         updated_at = UTC_TIMESTAMP()`,
      [
        studentId,
        subjectId,
        semesterId,
        component,
        Number(score),
        enteredBy
      ]
    );

    return await db.get(
      `SELECT
         id,
         student_id,
         subject_id,
         semester_id,
         component,
         score,
         status,
         entered_by,
         updated_at
       FROM marks
       WHERE student_id = ?
         AND subject_id = ?
         AND semester_id = ?
         AND component = ?`,
      [studentId, subjectId, semesterId, component]
    );
  }
};

module.exports = markModel;
