
const db = require('../config/database');
const { gradeFor } = require('../services/gradeService');
const ranks = require('../services/rankService');

const COMPONENTS = ['assignment', 'mid', 'final'];
const round = (n) => Math.round(n * 100) / 100;

// Approved marks of every student of a class for one semester
async function overviewData(classId, semesterId) {
  // Get class
  const cls = await db.get(
    'SELECT id, name FROM classes WHERE id = ?',
    [classId]
  );

  // Get semester and academic year
  const sem = await db.get(`
    SELECT
      s.id,
      s.name,
      s.academic_year_id,
      y.name AS year_name
    FROM semesters s
    JOIN academic_years y
      ON y.id = s.academic_year_id
    WHERE s.id = ?
  `, [semesterId]);

  if (!cls || !sem) return null;

  // Get active students enrolled in this class and academic year
  const students = await db.all(`
    SELECT
      st.user_id AS student_id,
      st.full_name,
      u.login_id
    FROM enrollments e
    JOIN students st ON st.user_id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE e.class_id = ?
      AND e.academic_year_id = ?
      AND u.is_active = 1
    ORDER BY st.full_name
  `, [classId, sem.academic_year_id]);

  // Get approved marks
  const approved = await db.all(`
    SELECT
      m.student_id,
      m.subject_id,
      m.component,
      m.score
    FROM marks m
    JOIN enrollments e
      ON e.student_id = m.student_id
      AND e.academic_year_id = ?
      AND e.class_id = ?
    WHERE m.semester_id = ?
      AND m.status = 'approved'
  `, [sem.academic_year_id, classId, semesterId]);

  // Get subjects assigned to this class
  const assignedSubjects = await db.all(
    `SELECT DISTINCT subject_id
     FROM assignments
     WHERE class_id = ?`,
    [classId]
  );

  const subjectIds = new Set(
    assignedSubjects.map(r => r.subject_id)
  );

  // Include subjects that already have approved marks
  approved.forEach(m => subjectIds.add(m.subject_id));

  const ids = [...subjectIds];

  // Get subject details
  let subjects = [];

  if (ids.length > 0) {
    const placeholders = ids.map(() => '?').join(',');

    subjects = await db.all(
      `SELECT id, name
       FROM subjects
       WHERE id IN (${placeholders})
       ORDER BY name`,
      ids
    );
  }

  // Organize marks by student and subject
  const parts = new Map();

  approved.forEach(m => {
    const key = m.student_id + '|' + m.subject_id;

    if (!parts.has(key)) {
      parts.set(key, {});
    }

    parts.get(key)[m.component] = m.score;
  });

  // Get semester rankings
  const ranking = await ranks.semesterRanking(
    classId,
    semesterId
  );

  const rankOf = new Map(
    ranking.ranked.map(r => [r.student_id, r.rank])
  );

  // Calculate each student's results
  const rows = students.map(s => {
    const per = {};
    let complete = 0;
    let sum = 0;

    subjects.forEach(sub => {
      const p = parts.get(
        s.student_id + '|' + sub.id
      ) || {};

      const has = COMPONENTS.every(
        c => p[c] !== undefined
      );

      const total = COMPONENTS.reduce(
        (t, c) => t + (p[c] || 0),
        0
      );

      per[sub.id] = {
        assignment:
          p.assignment === undefined ? null : p.assignment,

        mid:
          p.mid === undefined ? null : p.mid,

        final:
          p.final === undefined ? null : p.final,

        total: round(total),
        complete: has,
        grade: has ? gradeFor(total) : null
      };

      if (has) {
        complete++;
        sum += total;
      }
    });

    const average = complete
      ? round(sum / complete)
      : null;

    return {
      student_id: s.student_id,
      full_name: s.full_name,
      login_id: s.login_id,
      parts: per,
      completeCount: complete,
      average,
      grade: average === null ? null : gradeFor(average),
      rank: rankOf.get(s.student_id) || null
    };
  });

  return {
    class: cls,
    semester: {
      id: sem.id,
      name: sem.name,
      year: sem.year_name
    },
    subjects,
    rows,
    rankedCount: ranking.ranked.length
  };
}

// Return academic overview
exports.overview = async (req, res, next) => {
  try {
    const data = await overviewData(
      Number(req.query.classId),
      Number(req.query.semesterId)
    );

    if (!data) {
      return res.status(400).json({
        error: 'Choose a semester and a class'
      });
    }

    return res.json(data);
  } catch (error) {
    next(error);
  }
};

// A cell for Excel: quoted when needed,
// and safe against formula tricks
function csvCell(v) {
  let s = v === null || v === undefined
    ? ''
    : String(v);

  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) {
    s = "'" + s;
  }

  return /[",\n\r]/.test(s)
    ? '"' + s.replace(/"/g, '""') + '"'
    : s;
}

// Export academic overview as CSV
exports.overviewCsv = async (req, res, next) => {
  try {
    const data = await overviewData(
      Number(req.query.classId),
      Number(req.query.semesterId)
    );

    if (!data) {
      return res.status(400).json({
        error: 'Choose a semester and a class'
      });
    }

    const header = ['Student', 'ID'];

    data.subjects.forEach(s => {
      header.push(
        s.name + ' Assignment',
        s.name + ' Mid-exam',
        s.name + ' Final exam',
        s.name + ' Total'
      );
    });

    header.push(
      'Subjects complete',
      'Average',
      'Grade',
      'Rank'
    );

    const lines = [
      header.map(csvCell).join(',')
    ];

    data.rows.forEach(r => {
      const cells = [
        r.full_name,
        r.login_id
      ];

      data.subjects.forEach(s => {
        const p = r.parts[s.id];

        cells.push(
          p.assignment,
          p.mid,
          p.final,
          p.complete ? p.total : ''
        );
      });

      cells.push(
        r.completeCount + ' of ' + data.subjects.length,
        r.average,
        r.grade,
        r.rank
      );

      lines.push(
        cells.map(csvCell).join(',')
      );
    });

    const name = (
      'marks-' +
      data.class.name +
      '-' +
      data.semester.year +
      ' ' +
      data.semester.name
    ).replace(/[^\w\- ]+/g, '_') + '.csv';

    res.set(
      'Content-Type',
      'text/csv; charset=utf-8'
    );

    res.set(
      'Content-Disposition',
      'attachment; filename="' + name + '"'
    );

    return res.send('\uFEFF' + lines.join('\r\n'));

  } catch (error) {
    next(error);
  }
};
