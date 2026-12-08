
const db = require('../config/database');
const { gradeFor } = require('../services/gradeService');
const { canRegister } = require('../services/yearService');
const {
  MAX_GRADE,
  classNumber,
  targetClasses
} = require('../services/classService');
const ranks = require('../services/rankService');

// Get the current academic year.
async function currentYear() {
  return await db.get(
    `SELECT id, name
     FROM academic_years
     WHERE is_current = 1`
  );
}

// Get the student's information.
async function studentInfo(id) {
  return await db.get(
    `SELECT
       s.class_id,
       s.year_id,
       c.name AS class_name,
       y.name AS year_name
     FROM students s
     JOIN classes c ON c.id = s.class_id
     LEFT JOIN academic_years y ON y.id = s.year_id
     WHERE s.user_id = ?`,
    [id]
  );
}

// Get the logged-in student's basic information.
exports.me = async (req, res) => {
  try {
    const row = await db.get(
      `SELECT
         s.full_name,
         u.login_id,
         c.name AS class_name
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN classes c ON c.id = s.class_id
       WHERE s.user_id = ?`,
      [req.session.user.id]
    );

    if (!row) {
      return res.status(404).json({
        error: 'Student not found'
      });
    }

    res.json(row);
  } catch (error) {
    console.error('Student information error:', error);
    res.status(500).json({
      error: 'Failed to load student information'
    });
  }
};

// Return academic years in which the student is enrolled.
exports.resultYears = async (req, res) => {
  try {
    const studentId = req.session.user.id;

    // Every academic year the student was enrolled in, with the class
    // the student belonged to IN THAT YEAR (not the current class).
    const years = await db.all(
      `SELECT
         y.id,
         y.name,
         y.is_current,
         e.class_id,
         c.name AS class_name
       FROM enrollments e
       JOIN academic_years y
         ON y.id = e.academic_year_id
       JOIN classes c
         ON c.id = e.class_id
       WHERE e.student_id = ?
       ORDER BY y.id DESC`,
      [studentId]
    );

    res.json({ years });
  } catch (error) {
    console.error('Student result years error:', error);
    res.status(500).json({
      error: 'Failed to load academic years'
    });
  }
};

// Return results for one selected academic year.
// Both semesters are displayed separately.
exports.results = async (req, res) => {
  try {
    const studentId = Number(req.session.user.id);
    const yearId = Number(req.query.yearId);

    // Require academic-year selection.
    if (!Number.isInteger(yearId) || yearId <= 0) {
      return res.status(400).json({
        error: 'Please select an academic year first.'
      });
    }

    // Find the student's enrollment and historical class.
    const year = await db.get(
      `SELECT
         y.id,
         y.name,
         e.class_id,
         c.name AS class_name
       FROM enrollments e
       JOIN academic_years y
         ON y.id = e.academic_year_id
       JOIN classes c
         ON c.id = e.class_id
       WHERE e.student_id = ?
         AND y.id = ?`,
      [studentId, yearId]
    );

    if (!year) {
      return res.status(404).json({
        error: 'No enrollment found for the selected academic year.'
      });
    }

    // Load every semester belonging to the selected year.
    const semesterRows = await db.all(
      `SELECT
         id,
         name
       FROM semesters
       WHERE academic_year_id = ?
       ORDER BY id ASC`,
      [yearId]
    );

    const semesters = semesterRows.map(s => ({
      id: s.id,
      name: s.name,
      year_id: year.id,
      year: year.name,
      subjects: [],
      completed_subject_count: 0,
      incomplete_subject_count: 0,
      average: null,
      grade: null,
      rank: null
    }));

    const semesterMap = new Map(
      semesters.map(s => [Number(s.id), s])
    );

    // Retrieve approved marks for the selected academic year only.
    const rows = await db.all(
      `SELECT
         sem.id AS semester_id,
         sub.id AS subject_id,
         sub.name AS subject_name,
         m.component,
         m.score
       FROM marks m
       JOIN semesters sem
         ON sem.id = m.semester_id
       JOIN subjects sub
         ON sub.id = m.subject_id
       WHERE m.student_id = ?
         AND sem.academic_year_id = ?
         AND m.status = 'approved'
       ORDER BY sem.id, sub.name`,
      [studentId, yearId]
    );

    // Organize marks by semester and subject.
    for (const r of rows) {
      const sem = semesterMap.get(Number(r.semester_id));

      if (!sem) continue;

      let sub = sem.subjects.find(
        x => x.id === r.subject_id
      );

      if (!sub) {
        sub = {
          id: r.subject_id,
          name: r.subject_name,
          assignment: null,
          mid: null,
          final: null,
          total: null,
          complete: false,
          grade: null
        };

        sem.subjects.push(sub);
      }

      sub[r.component] = Number(r.score);
    }

    // Calculate semester totals, grades, averages, and rankings.
    for (const s of semesters) {
      let complete = 0;
      let sum = 0;

      for (const sub of s.subjects) {
        sub.complete =
          sub.assignment !== null &&
          sub.mid !== null &&
          sub.final !== null;

        // Do not present an incomplete result as a final total.
        sub.total = sub.complete
          ? Math.round(
              (
                sub.assignment +
                sub.mid +
                sub.final
              ) * 100
            ) / 100
          : null;

        sub.grade = sub.complete
          ? gradeFor(sub.total)
          : null;

        if (sub.complete) {
          complete++;
          sum += sub.total;
        }
      }

      s.completed_subject_count = complete;
      s.incomplete_subject_count =
        s.subjects.length - complete;

      s.average = complete
        ? Math.round((sum / complete) * 10) / 10
        : null;

      s.grade = complete
        ? gradeFor(s.average)
        : null;

      const ranking = await ranks.semesterRanking(
        year.class_id,
        s.id
      );

      const mine = ranking && ranking.ranked.find(
        r => Number(r.student_id) === studentId
      );

      s.rank = mine
        ? {
            position: mine.rank,
            of: ranking.ranked.length
          }
        : null;
    }

    // Calculate the selected academic year's ranking.
    const yearRanking = await ranks.yearRanking(
      year.class_id,
      year.id
    );

    const mine = yearRanking && yearRanking.ranked.find(
      r => Number(r.student_id) === studentId
    );

    const yearSummary = {
      id: year.id,
      name: year.name,
      class_id: year.class_id,
      class_name: year.class_name,
      average: mine ? mine.average : null,
      rank: mine
        ? {
            position: mine.rank,
            of: yearRanking.ranked.length
          }
        : null
    };

    const student = await db.get(
      `SELECT s.full_name, u.login_id
       FROM students s
       JOIN users u ON u.id = s.user_id
       WHERE s.user_id = ?`,
      [studentId]
    );

    // Results change when marks are approved: never serve a cached copy.
    res.set('Cache-Control', 'no-store');

    res.json({
      student: student || null,

      academic_year: {
        id: year.id,
        name: year.name
      },

      class: {
        id: year.class_id,
        name: year.class_name
      },

      semesters,

      years: [yearSummary]
    });

  } catch (error) {
    console.error('Student results error:', error);
    res.status(500).json({
      error: 'Failed to load student results'
    });
  }
};

// What the student sees about "Register for the next class".
exports.nextClass = async (req, res) => {
  try {
    const studentId = req.session.user.id;

    const year = await currentYear();
    const me = await studentInfo(studentId);

    if (!me) {
      return res.status(404).json({
        error: 'Student not found'
      });
    }

    const grade = classNumber(me.class_name);
    const finished =
      grade !== null && grade >= MAX_GRADE;

    const allClasses = await db.all(
      'SELECT id, name FROM classes'
    );

    const classes = targetClasses(
      me.class_name,
      allClasses
    );

    // Grade 12 students finish school.
    if (!year || finished) {
      return res.json({
        year: year || null,
        registered: false,
        eligible: false,
        finished,
        currentClass: me.class_name,
        classes: [],
        request: null,
        nextGrade: null
      });
    }

    const request = await db.get(
      `SELECT
         r.status,
         r.note,
         c.name AS to_class
       FROM promotion_requests r
       JOIN classes c ON c.id = r.to_class_id
       WHERE r.student_id = ?
         AND r.academic_year_id = ?`,
      [studentId, year.id]
    );

    const registered = me.year_id === year.id;

    const open =
      !registered &&
      canRegister(me.year_name, year.name);

    const eligible =
      open &&
      classes.length > 0 &&
      (!request || request.status === 'rejected');

    res.json({
      year,
      registered,
      open,
      eligible,
      finished: false,
      noClasses: open && classes.length === 0 && !request,
      nextGrade: grade === null ? null : grade + 1,
      currentClass: me.class_name,
      classes,
      request: request || null
    });
  } catch (error) {
    console.error('Next class error:', error);
    res.status(500).json({
      error: 'Failed to load next-class information'
    });
  }
};

// Submit a request to register for the next class.
exports.requestNextClass = async (req, res) => {
  try {
    const studentId = req.session.user.id;

    const classId = Number(
      (req.body && req.body.classId) || 0
    );

    if (!classId) {
      return res.status(400).json({
        error: 'Choose a class.'
      });
    }

    const year = await currentYear();

    if (!year) {
      return res.status(409).json({
        error: 'Registration is not open yet.'
      });
    }

    const me = await studentInfo(studentId);

    if (!me) {
      return res.status(404).json({
        error: 'Student not found.'
      });
    }

    const grade = classNumber(me.class_name);

    if (grade !== null && grade >= MAX_GRADE) {
      return res.status(409).json({
        error:
          'Grade ' + MAX_GRADE +
          ' is the last grade, so there is no next class.'
      });
    }

    if (me.year_id === year.id) {
      return res.status(409).json({
        error: 'You are already registered for this academic year.'
      });
    }

    if (!canRegister(me.year_name, year.name)) {
      return res.status(409).json({
        error:
          'Registration is not open for you yet. ' +
          'It opens for the next academic year after yours.'
      });
    }

    const allClasses = await db.all(
      'SELECT id, name FROM classes'
    );

    const allowed = targetClasses(
      me.class_name,
      allClasses
    );

    if (!allowed.some(c => c.id === classId)) {
      return res.status(400).json({
        error: 'You can only apply for a class of the next grade.'
      });
    }

    const existing = await db.get(
      `SELECT id, status
       FROM promotion_requests
       WHERE student_id = ?
         AND academic_year_id = ?`,
      [studentId, year.id]
    );

    if (existing && existing.status !== 'rejected') {
      return res.status(409).json({
        error: 'You already sent a request for this academic year.'
      });
    }

    if (existing) {
      await db.run(
        `UPDATE promotion_requests
         SET to_class_id = ?,
             from_class_id = ?,
             status = 'pending',
             note = NULL,
             created_at = UTC_TIMESTAMP(),
             decided_at = NULL
         WHERE id = ?`,
        [classId, me.class_id, existing.id]
      );
    } else {
      await db.run(
        `INSERT INTO promotion_requests
           (student_id, from_class_id, to_class_id, academic_year_id)
         VALUES (?, ?, ?, ?)`,
        [studentId, me.class_id, classId, year.id]
      );
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Next-class request error:', error);
    res.status(500).json({
      error: 'Failed to submit registration request'
    });
  }
};
