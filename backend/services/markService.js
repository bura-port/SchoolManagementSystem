
const db = require('../config/database');

const COMPONENTS = ['assignment', 'mid', 'final'];

exports.COMPONENTS = COMPONENTS;

exports.componentOf = (value) =>
  COMPONENTS.includes(value) ? value : 'assignment';

// Get the current semester
exports.currentSemester = async () => {
  return await db.get(`
    SELECT
      s.id,
      CONCAT(y.name, ' · ', s.name) AS label
    FROM semesters s
    JOIN academic_years y
      ON y.id = s.academic_year_id
    WHERE s.is_current = 1
    LIMIT 1
  `);
};

// Get an assignment only if it belongs to this teacher
exports.getAssignment = async (teacherId, assignmentId) => {
  return await db.get(`
    SELECT
      a.id,
      a.class_id,
      a.subject_id,
      c.name AS class_name,
      s.name AS subject_name
    FROM assignments a
    JOIN classes c ON c.id = a.class_id
    JOIN subjects s ON s.id = a.subject_id
    WHERE a.id = ? AND a.teacher_id = ?
  `, [assignmentId, teacherId]);
};

// Get the student marks sheet.
// executor can be the normal database connection or a transaction.
async function sheet(assignment, semesterId, component, executor = db) {
  const students = await executor.all(`
    SELECT
      st.user_id AS student_id,
      st.full_name,
      u.login_id
    FROM semesters sem
    JOIN enrollments e
      ON e.academic_year_id = sem.academic_year_id
      AND e.class_id = ?
    JOIN students st
      ON st.user_id = e.student_id
    JOIN users u
      ON u.id = st.user_id
    WHERE sem.id = ?
      AND u.is_active = 1
    ORDER BY st.full_name
  `, [assignment.class_id, semesterId]);

  const found = await executor.all(`
    SELECT
      student_id,
      component,
      score,
      status,
      return_note
    FROM marks
    WHERE subject_id = ?
      AND semester_id = ?
  `, [assignment.subject_id, semesterId]);

  const parts = new Map();

  for (const mark of found) {
    if (!parts.has(mark.student_id)) {
      parts.set(mark.student_id, {});
    }

    parts.get(mark.student_id)[mark.component] = mark;
  }

  return students.map(student => {
    const p = parts.get(student.student_id) || {};
    const current = p[component] || null;

    const othersTotal = COMPONENTS
      .filter(c => c !== component)
      .reduce(
        (sum, c) => sum + (p[c] ? Number(p[c].score) : 0),
        0
      );

    return {
      ...student,
      score: current ? Number(current.score) : null,
      status: current ? current.status : null,
      return_note: current ? current.return_note : null,
      assignment: p.assignment ? Number(p.assignment.score) : null,
      mid: p.mid ? Number(p.mid.score) : null,
      final: p.final ? Number(p.final.score) : null,
      others_total: Math.round(othersTotal * 100) / 100
    };
  });
}

exports.sheet = sheet;

// Save marks as drafts.
// If the three components exceed 100, the whole transaction rolls back.
exports.saveMarks = async (
  teacherId,
  assignment,
  semesterId,
  component,
  entries
) => {
  return await db.transaction(async tx => {
    const rows = await sheet(assignment, semesterId, component, tx);

    const byId = new Map(
      rows.map(row => [Number(row.student_id), row])
    );

    let saved = 0;

    for (const entry of entries) {
      const studentId = Number(entry.studentId);
      const score = Number(entry.score);

      const row = byId.get(studentId);

      if (!row) continue;

      if (!Number.isFinite(score) || score < 0 || score > 100) {
        const err = new Error(
          `Invalid mark for ${row.full_name}. Marks must be between 0 and 100.`
        );
        err.code = 'INVALID_MARK';
        throw err;
      }

      const existing = await tx.get(`
        SELECT id, score, status
        FROM marks
        WHERE student_id = ?
          AND subject_id = ?
          AND semester_id = ?
          AND component = ?
        LIMIT 1
        FOR UPDATE
      `, [
        studentId,
        assignment.subject_id,
        semesterId,
        component
      ]);

      // Submitted and approved marks are locked.
      if (
        existing &&
        (existing.status === 'submitted' ||
         existing.status === 'approved')
      ) {
        continue;
      }

      const total = Math.round(
        (score + row.others_total) * 100
      ) / 100;

      if (total > 100) {
        const err = new Error(
          `${row.full_name}: assignment, mid-exam and final exam together would be ${total}. They cannot add up to more than 100.`
        );

        err.code = 'MARK_LIMIT';
        throw err;
      }

      if (!existing) {
        const result = await tx.run(`
          INSERT INTO marks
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
        `, [
          studentId,
          assignment.subject_id,
          semesterId,
          component,
          score,
          teacherId
        ]);

        await tx.run(`
          INSERT INTO audit_log
            (mark_id, changed_by, action, old_value, new_value)
          VALUES (?, ?, ?, ?, ?)
        `, [
          result.insertId,
          teacherId,
          'enter ' + component,
          null,
          String(score)
        ]);

        saved++;
      } else if (
        Number(existing.score) !== score ||
        existing.status === 'returned'
      ) {
        await tx.run(`
          UPDATE marks
          SET score = ?,
              status = 'draft',
              entered_by = ?,
              updated_at = UTC_TIMESTAMP()
          WHERE id = ?
        `, [score, teacherId, existing.id]);

        await tx.run(`
          INSERT INTO audit_log
            (mark_id, changed_by, action, old_value, new_value)
          VALUES (?, ?, ?, ?, ?)
        `, [
          existing.id,
          teacherId,
          'edit ' + component,
          String(existing.score),
          String(score)
        ]);

        saved++;
      }
    }

    return saved;
  });
};

// Submit marks for management approval
exports.submit = async (
  teacherId,
  assignment,
  semesterId,
  component
) => {
  return await db.transaction(async tx => {
    const rows = await sheet(
      assignment,
      semesterId,
      component,
      tx
    );

    if (!rows.length) {
      return { error: 'This class has no active students' };
    }

    if (rows.some(row => row.score === null)) {
      return {
        error: 'Enter a mark for every student before submitting'
      };
    }

    const open = rows.filter(row =>
      row.status === 'draft' || row.status === 'returned'
    );

    if (!open.length) {
      return { error: 'There is nothing new to submit' };
    }

    let count = 0;

    for (const row of open) {
      const mark = await tx.get(`
        SELECT id, status
        FROM marks
        WHERE student_id = ?
          AND subject_id = ?
          AND semester_id = ?
          AND component = ?
        LIMIT 1
        FOR UPDATE
      `, [
        row.student_id,
        assignment.subject_id,
        semesterId,
        component
      ]);

      if (!mark || !['draft', 'returned'].includes(mark.status)) {
        continue;
      }

      const result = await tx.run(`
        UPDATE marks
        SET status = 'submitted',
            return_note = NULL,
            updated_at = UTC_TIMESTAMP()
        WHERE id = ?
          AND status IN ('draft', 'returned')
      `, [mark.id]);

      if (result.changes > 0) {
        await tx.run(`
          INSERT INTO audit_log
            (mark_id, changed_by, action, old_value, new_value)
          VALUES (?, ?, ?, ?, ?)
        `, [
          mark.id,
          teacherId,
          'submit ' + component,
          row.status,
          'submitted'
        ]);

        count++;
      }
    }

    return { count };
  });
};
