
const db = require('../config/database');
const marks = require('../services/markService');

const STATUSES = ['present', 'absent', 'late', 'excused'];

function pad(n) {
  return String(n).padStart(2, '0');
}

function today() {
  const d = new Date();

  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate())
  );
}

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) {
    return false;
  }

  const d = new Date(s + 'T00:00:00Z');

  return (
    !Number.isNaN(d.getTime()) &&
    d.toISOString().slice(0, 10) === s
  );
}

// Students registered in the class for the current semester's academic year
async function roster(classId) {
  const semester = await marks.currentSemester();

  if (!semester) {
    return null;
  }

  return await db.all(
    `SELECT
       st.user_id AS student_id,
       st.full_name,
       u.login_id
     FROM semesters sem
     JOIN enrollments e
       ON e.academic_year_id = sem.academic_year_id
       AND e.class_id = ?
     JOIN students st ON st.user_id = e.student_id
     JOIN users u ON u.id = st.user_id
     WHERE sem.id = ?
       AND u.is_active = 1
     ORDER BY st.full_name`,
    [classId, semester.id]
  );
}

// ---------- Teacher: Get attendance sheet ----------
exports.teacherSheet = async (req, res, next) => {
  try {
    const assignmentId = Number(req.params.assignmentId);

    const a = await marks.getAssignment(
      req.session.user.id,
      assignmentId
    );

    if (!a) {
      return res.status(404).json({
        error: 'Class not found'
      });
    }

    const date = validDate(req.query.date)
      ? req.query.date
      : today();

    const students = await roster(a.class_id);

    if (!students) {
      return res.status(409).json({
        error: 'No semester is open. Ask management to set the current semester.'
      });
    }

    const existingRows = await db.all(
      `SELECT student_id, status
       FROM attendance
       WHERE subject_id = ?
         AND class_id = ?
         AND date = ?`,
      [a.subject_id, a.class_id, date]
    );

    const existing = new Map(
      existingRows.map(row => [
        row.student_id,
        row.status
      ])
    );

    return res.json({
      class_name: a.class_name,
      subject_name: a.subject_name,
      date,
      students: students.map(student => ({
        ...student,
        status: existing.get(student.student_id) || null
      }))
    });
  } catch (error) {
    next(error);
  }
};

// ---------- Teacher: Save attendance ----------
exports.teacherSave = async (req, res, next) => {
  try {
    const teacherId = req.session.user.id;

    const a = await marks.getAssignment(
      teacherId,
      Number(req.params.assignmentId)
    );

    if (!a) {
      return res.status(404).json({
        error: 'Class not found'
      });
    }

    const body = req.body || {};
    const date = String(body.date || '');

    if (!validDate(date)) {
      return res.status(400).json({
        error: 'Choose a valid date.'
      });
    }

    if (date > today()) {
      return res.status(400).json({
        error: 'You cannot mark attendance for a future date.'
      });
    }

    const students = await roster(a.class_id);

    if (!students) {
      return res.status(409).json({
        error: 'No semester is open.'
      });
    }

    const allowed = new Set(
      students.map(student => Number(student.student_id))
    );

    const entries = Array.isArray(body.entries)
      ? body.entries
      : [];

    let saved = 0;

    await db.transaction(async tx => {
      for (const entry of entries) {
        const id = Number(entry.studentId);

        if (
          !allowed.has(id) ||
          !STATUSES.includes(entry.status)
        ) {
          continue;
        }

        await tx.run(
          `INSERT INTO attendance
            (student_id, subject_id, class_id, date, status, marked_by)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             status = VALUES(status),
             marked_by = VALUES(marked_by),
             class_id = VALUES(class_id)`,
          [
            id,
            a.subject_id,
            a.class_id,
            date,
            entry.status,
            teacherId
          ]
        );

        saved++;
      }
    });

    return res.json({ saved });
  } catch (error) {
    next(error);
  }
};

// ---------- Student: Get own attendance summary ----------
exports.studentSummary = async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT
         a.date,
         a.status,
         sub.name AS subject
       FROM attendance a
       JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.student_id = ?
       ORDER BY a.date DESC`,
      [req.session.user.id]
    );

    const totals = {
      present: 0,
      absent: 0,
      late: 0,
      excused: 0
    };

    const bySubject = new Map();

    rows.forEach(row => {
      if (Object.prototype.hasOwnProperty.call(totals, row.status)) {
        totals[row.status]++;
      }

      if (!bySubject.has(row.subject)) {
        bySubject.set(row.subject, {
          name: row.subject,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0
        });
      }

      if (
        Object.prototype.hasOwnProperty.call(
          bySubject.get(row.subject),
          row.status
        )
      ) {
        bySubject.get(row.subject)[row.status]++;
      }
    });

    // Excused days are not counted against the student
    const counted = rows.length - totals.excused;

    const percent = counted > 0
      ? Math.round(
          ((totals.present + totals.late) / counted) * 100
        )
      : 100;

    return res.json({
      total: rows.length,
      ...totals,
      percent,
      subjects: [...bySubject.values()].sort(
        (a, b) => a.name.localeCompare(b.name)
      ),
      recent: rows
        .filter(
          row =>
            row.status === 'absent' ||
            row.status === 'late'
        )
        .slice(0, 10)
    });
  } catch (error) {
    next(error);
  }
};

// ---------- Management: Class attendance summary ----------
exports.managementSummary = async (req, res, next) => {
  try {
    const cls = await db.get(
      'SELECT id, name FROM classes WHERE id = ?',
      [Number(req.query.classId)]
    );

    if (!cls) {
      return res.status(400).json({
        error: 'Choose a class'
      });
    }

    const to = validDate(req.query.to)
      ? req.query.to
      : today();

    const from = validDate(req.query.from)
      ? req.query.from
      : new Date(
          Date.parse(to + 'T00:00:00Z') - 30 * 86400000
        ).toISOString().slice(0, 10);

    const counted = await db.all(
      `SELECT
         a.student_id,
         st.full_name,
         u.login_id,
         SUM(a.status = 'present') AS present,
         SUM(a.status = 'absent') AS absent,
         SUM(a.status = 'late') AS late,
         SUM(a.status = 'excused') AS excused
       FROM attendance a
       JOIN students st ON st.user_id = a.student_id
       JOIN users u ON u.id = a.student_id
       WHERE a.class_id = ?
         AND a.date BETWEEN ? AND ?
       GROUP BY
         a.student_id,
         st.full_name,
         u.login_id`,
      [cls.id, from, to]
    );

    const byId = new Map(
      counted.map(row => [
        Number(row.student_id),
        {
          ...row,
          present: Number(row.present || 0),
          absent: Number(row.absent || 0),
          late: Number(row.late || 0),
          excused: Number(row.excused || 0)
        }
      ])
    );

    const students = await roster(cls.id);

    (students || []).forEach(student => {
      const studentId = Number(student.student_id);

      if (!byId.has(studentId)) {
        byId.set(studentId, {
          ...student,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0
        });
      }
    });

    const rows = [...byId.values()]
      .map(row => {
        const base =
          row.present +
          row.absent +
          row.late;

        return {
          ...row,
          percent: base > 0
            ? Math.round(
                ((row.present + row.late) / base) * 100
              )
            : null
        };
      })
      .sort((a, b) =>
        a.full_name.localeCompare(b.full_name)
      );

    const dayResult = await db.get(
      `SELECT COUNT(DISTINCT date) AS n
       FROM attendance
       WHERE class_id = ?
         AND date BETWEEN ? AND ?`,
      [cls.id, from, to]
    );

    return res.json({
      class: cls,
      from,
      to,
      days: Number(dayResult.n || 0),
      rows
    });
  } catch (error) {
    next(error);
  }
};
