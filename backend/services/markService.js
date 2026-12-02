const db = require('../config/database');

const COMPONENTS = ['assignment', 'mid', 'final'];
exports.COMPONENTS = COMPONENTS;
exports.componentOf = (value) => (COMPONENTS.includes(value) ? value : 'assignment');

exports.currentSemester = () => db.prepare(`
  SELECT s.id, y.name || ' · ' || s.name AS label
  FROM semesters s JOIN academic_years y ON y.id = s.academic_year_id
  WHERE s.is_current = 1
`).get();

// Returns the assignment only if it belongs to this teacher
exports.getAssignment = (teacherId, assignmentId) => db.prepare(`
  SELECT a.id, a.class_id, a.subject_id, c.name AS class_name, s.name AS subject_name
  FROM assignments a
  JOIN classes c ON c.id = a.class_id
  JOIN subjects s ON s.id = a.subject_id
  WHERE a.id = ? AND a.teacher_id = ?
`).get(assignmentId, teacherId);

// The students registered in this class for the year of the semester.
// For each student: the selected part, plus the other two parts for context.
function sheet(assignment, semesterId, component) {
  const students = db.prepare(`
    SELECT st.user_id AS student_id, st.full_name, u.login_id
    FROM semesters sem
    JOIN enrollments e ON e.academic_year_id = sem.academic_year_id AND e.class_id = ?
    JOIN students st ON st.user_id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE sem.id = ? AND u.is_active = 1
    ORDER BY st.full_name
  `).all(assignment.class_id, semesterId);

  const found = db.prepare(`
    SELECT student_id, component, score, status, return_note
    FROM marks WHERE subject_id = ? AND semester_id = ?
  `).all(assignment.subject_id, semesterId);

  const parts = new Map();
  found.forEach(m => {
    if (!parts.has(m.student_id)) parts.set(m.student_id, {});
    parts.get(m.student_id)[m.component] = m;
  });

  return students.map(s => {
    const p = parts.get(s.student_id) || {};
    const current = p[component] || null;
    const othersTotal = COMPONENTS
      .filter(c => c !== component)
      .reduce((sum, c) => sum + (p[c] ? p[c].score : 0), 0);
    return {
      ...s,
      score: current ? current.score : null,
      status: current ? current.status : null,
      return_note: current ? current.return_note : null,
      assignment: p.assignment ? p.assignment.score : null,
      mid: p.mid ? p.mid.score : null,
      final: p.final ? p.final.score : null,
      others_total: Math.round(othersTotal * 100) / 100
    };
  });
}
exports.sheet = sheet;

// Saves drafts. If any student's three parts would add up to more than 100,
// nothing is saved and the error names the student.
exports.saveMarks = db.transaction((teacherId, assignment, semesterId, component, entries) => {
  const rows = sheet(assignment, semesterId, component);
  const byId = new Map(rows.map(r => [r.student_id, r]));
  const find = db.prepare(
    'SELECT id, score, status FROM marks WHERE student_id = ? AND subject_id = ? AND semester_id = ? AND component = ?');
  const insert = db.prepare(
    "INSERT INTO marks (student_id, subject_id, semester_id, component, score, status, entered_by) VALUES (?, ?, ?, ?, ?, 'draft', ?)");
  const update = db.prepare(
    "UPDATE marks SET score = ?, status = 'draft', entered_by = ?, updated_at = datetime('now') WHERE id = ?");
  const log = db.prepare(
    'INSERT INTO audit_log (mark_id, changed_by, action, old_value, new_value) VALUES (?, ?, ?, ?, ?)');

  let saved = 0;
  for (const e of entries) {
    const row = byId.get(e.studentId);
    if (!row) continue;
    const existing = find.get(e.studentId, assignment.subject_id, semesterId, component);
    if (existing && (existing.status === 'submitted' || existing.status === 'approved')) continue; // locked

    const total = Math.round((e.score + row.others_total) * 100) / 100;
    if (total > 100) {
      const err = new Error(row.full_name + ': assignment, mid-exam and final exam together would be ' +
        total + '. They cannot add up to more than 100.');
      err.code = 'MARK_LIMIT';
      throw err;
    }

    if (!existing) {
      const r = insert.run(e.studentId, assignment.subject_id, semesterId, component, e.score, teacherId);
      log.run(r.lastInsertRowid, teacherId, 'enter ' + component, null, String(e.score));
      saved++;
    } else if (existing.score !== e.score || existing.status === 'returned') {
      update.run(e.score, teacherId, existing.id);
      log.run(existing.id, teacherId, 'edit ' + component, String(existing.score), String(e.score));
      saved++;
    }
  }
  return saved;
});

exports.submit = db.transaction((teacherId, assignment, semesterId, component) => {
  const rows = sheet(assignment, semesterId, component);
  if (!rows.length) return { error: 'This class has no active students' };
  if (rows.some(r => r.score === null)) {
    return { error: 'Enter a mark for every student before submitting' };
  }
  const open = rows.filter(r => r.status === 'draft' || r.status === 'returned');
  if (!open.length) return { error: 'There is nothing new to submit' };

  const find = db.prepare(
    'SELECT id FROM marks WHERE student_id = ? AND subject_id = ? AND semester_id = ? AND component = ?');
  const set = db.prepare(
    "UPDATE marks SET status = 'submitted', return_note = NULL, updated_at = datetime('now') WHERE id = ?");
  const log = db.prepare(
    'INSERT INTO audit_log (mark_id, changed_by, action, old_value, new_value) VALUES (?, ?, ?, ?, ?)');
  open.forEach(r => {
    const m = find.get(r.student_id, assignment.subject_id, semesterId, component);
    set.run(m.id);
    log.run(m.id, teacherId, 'submit ' + component, r.status, 'submitted');
  });
  return { count: open.length };
});