
const db = require('../config/database');

const COMPONENTS = ['assignment', 'mid', 'final'];

// Find submitted marks belonging to a particular group
async function submittedInGroup(semesterId, classId, subjectId, component) {
  const rows = await db.all(`
    SELECT m.id
    FROM marks m
    JOIN students st ON st.user_id = m.student_id
    JOIN semesters sem ON sem.id = m.semester_id
    LEFT JOIN enrollments e
      ON e.student_id = m.student_id
      AND e.academic_year_id = sem.academic_year_id
    WHERE m.semester_id = ?
      AND m.subject_id = ?
      AND m.component = ?
      AND COALESCE(e.class_id, st.class_id) = ?
      AND m.status = 'submitted'
  `, [semesterId, subjectId, component, classId]);

  return rows.map(row => row.id);
}

// Update marks and record decisions atomically
async function decide(adminId, ids, status, note) {
  return await db.transaction(async tx => {
    let count = 0;

    for (const id of ids) {
      const result = await tx.run(`
        UPDATE marks
        SET status = ?,
            return_note = ?,
            updated_at = UTC_TIMESTAMP()
        WHERE id = ? AND status = 'submitted'
      `, [status, note, id]);

      // Only create an audit record if the mark was actually updated.
      if (result.changes > 0) {
        await tx.run(`
          INSERT INTO audit_log
            (mark_id, changed_by, action, old_value, new_value)
          VALUES (?, ?, ?, ?, ?)
        `, [
          id,
          adminId,
          status === 'approved' ? 'approve' : 'return',
          'submitted',
          status
        ]);

        count++;
      }
    }

    return count;
  });
}

// Shared handler for approval and returning marks
function decideHandler(status) {
  return async (req, res, next) => {
    try {
      const semesterId = Number(req.body.semesterId);
      const classId = Number(req.body.classId);
      const subjectId = Number(req.body.subjectId);

      const component = String(req.body.component || '');
      const note = String(req.body.note || '').trim().slice(0, 200);

      if (
        !Number.isInteger(semesterId) || semesterId <= 0 ||
        !Number.isInteger(classId) || classId <= 0 ||
        !Number.isInteger(subjectId) || subjectId <= 0
      ) {
        return res.status(400).json({
          error: 'Invalid semester, class, or subject'
        });
      }

      if (!COMPONENTS.includes(component)) {
        return res.status(400).json({
          error: 'Unknown mark type'
        });
      }

      if (status === 'returned' && !note) {
        return res.status(400).json({
          error: 'Write a note telling the teacher what to correct'
        });
      }

      const ids = await submittedInGroup(
        semesterId,
        classId,
        subjectId,
        component
      );

      if (!ids.length) {
        return res.status(400).json({
          error: 'There are no submitted marks to review'
        });
      }

      const count = await decide(
        req.session.user.id,
        ids,
        status,
        status === 'returned' ? note : null
      );

      res.json({ count });
    } catch (err) {
      next(err);
    }
  };
}

// Get marks grouped by class, subject, and component
exports.list = async (req, res, next) => {
  try {
    const current = await db.get(`
      SELECT id
      FROM semesters
      WHERE is_current = 1
      LIMIT 1
    `);

    const requestedSemester = Number(req.query.semesterId);

    const semesterId =
      Number.isInteger(requestedSemester) && requestedSemester > 0
        ? requestedSemester
        : current?.id;

    if (!semesterId) {
      return res.json({ groups: [] });
    }

    const rows = await db.all(`
      SELECT
        m.id,
        m.score,
        m.status,
        m.return_note,
        m.component,
        st.full_name,
        u.login_id,
        c.id AS class_id,
        m.subject_id,
        c.name AS class_name,
        sub.name AS subject_name,
        t.full_name AS teacher_name
      FROM marks m
      JOIN students st ON st.user_id = m.student_id
      JOIN users u ON u.id = m.student_id
      JOIN semesters sem ON sem.id = m.semester_id
      LEFT JOIN enrollments e
        ON e.student_id = m.student_id
        AND e.academic_year_id = sem.academic_year_id
      JOIN classes c
        ON c.id = COALESCE(e.class_id, st.class_id)
      JOIN subjects sub ON sub.id = m.subject_id
      LEFT JOIN assignments a
        ON a.class_id = c.id
        AND a.subject_id = m.subject_id
      LEFT JOIN teachers t ON t.user_id = a.teacher_id
      WHERE m.semester_id = ?
      ORDER BY
        c.name,
        sub.name,
        m.component,
        st.full_name
    `, [semesterId]);

    const groups = [];
    const groupMap = new Map();

    for (const r of rows) {
      const key = `${r.class_id}-${r.subject_id}-${r.component}`;

      let group = groupMap.get(key);

      if (!group) {
        group = {
          semester_id: semesterId,
          class_id: r.class_id,
          subject_id: r.subject_id,
          component: r.component,
          class_name: r.class_name,
          subject_name: r.subject_name,
          teacher_name: r.teacher_name,
          counts: {
            draft: 0,
            submitted: 0,
            approved: 0,
            returned: 0
          },
          marks: []
        };

        groupMap.set(key, group);
        groups.push(group);
      }

      if (Object.prototype.hasOwnProperty.call(group.counts, r.status)) {
        group.counts[r.status]++;
      }

      group.marks.push({
        full_name: r.full_name,
        login_id: r.login_id,
        score: r.score,
        status: r.status,
        return_note: r.return_note
      });
    }

    res.json({ groups });
  } catch (err) {
    next(err);
  }
};

// Approve submitted marks
exports.approve = decideHandler('approved');

// Return submitted marks for correction
exports.sendBack = decideHandler('returned');
