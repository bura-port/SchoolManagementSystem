const db = require('../config/database');

const COMPONENTS = ['assignment', 'mid', 'final'];

function submittedInGroup(semesterId, classId, subjectId, component) {
  return db.prepare(`
    SELECT m.id
    FROM marks m
    JOIN students st ON st.user_id = m.student_id
    JOIN semesters sem ON sem.id = m.semester_id
    LEFT JOIN enrollments e ON e.student_id = m.student_id AND e.academic_year_id = sem.academic_year_id
    WHERE m.semester_id = ? AND m.subject_id = ? AND m.component = ?
      AND COALESCE(e.class_id, st.class_id) = ? AND m.status = 'submitted'
  `).all(semesterId, subjectId, component, classId).map(r => r.id);
}

const decide = db.transaction((adminId, ids, status, note) => {
  const set = db.prepare(
    "UPDATE marks SET status = ?, return_note = ?, updated_at = datetime('now') WHERE id = ? AND status = 'submitted'");
  const log = db.prepare(
    'INSERT INTO audit_log (mark_id, changed_by, action, old_value, new_value) VALUES (?, ?, ?, ?, ?)');
  ids.forEach(id => {
    set.run(status, note, id);
    log.run(id, adminId, status === 'approved' ? 'approve' : 'return', 'submitted', status);
  });
});

function decideHandler(status) {
  return (req, res) => {
    const semesterId = Number(req.body.semesterId);
    const classId = Number(req.body.classId);
    const subjectId = Number(req.body.subjectId);
    const component = String(req.body.component || '');
    const note = String(req.body.note || '').trim().slice(0, 200);
    if (!COMPONENTS.includes(component)) {
      return res.status(400).json({ error: 'Unknown mark type' });
    }
    if (status === 'returned' && !note) {
      return res.status(400).json({ error: 'Write a note telling the teacher what to correct' });
    }
    const ids = submittedInGroup(semesterId, classId, subjectId, component);
    if (!ids.length) return res.status(400).json({ error: 'There are no submitted marks to review' });
    decide(req.session.user.id, ids, status, status === 'returned' ? note : null);
    res.json({ count: ids.length });
  };
}

exports.list = (req, res) => {
  const current = db.prepare('SELECT id FROM semesters WHERE is_current = 1').get();
  const semesterId = Number(req.query.semesterId) || (current && current.id);
  if (!semesterId) return res.json({ groups: [] });

  const rows = db.prepare(`
    SELECT m.id, m.score, m.status, m.return_note, m.component,
           st.full_name, u.login_id, c.id AS class_id, m.subject_id,
           c.name AS class_name, sub.name AS subject_name, t.full_name AS teacher_name
    FROM marks m
    JOIN students st ON st.user_id = m.student_id
    JOIN users u ON u.id = m.student_id
    JOIN semesters sem ON sem.id = m.semester_id
    LEFT JOIN enrollments e ON e.student_id = m.student_id AND e.academic_year_id = sem.academic_year_id
    JOIN classes c ON c.id = COALESCE(e.class_id, st.class_id)
    JOIN subjects sub ON sub.id = m.subject_id
    LEFT JOIN assignments a ON a.class_id = c.id AND a.subject_id = m.subject_id
    LEFT JOIN teachers t ON t.user_id = a.teacher_id
    WHERE m.semester_id = ?
    ORDER BY c.name, sub.name, m.component, st.full_name
  `).all(semesterId);

  const groups = [];
  rows.forEach(r => {
    let g = groups.find(x => x.class_id === r.class_id && x.subject_id === r.subject_id && x.component === r.component);
    if (!g) {
      g = {
        semester_id: semesterId, class_id: r.class_id, subject_id: r.subject_id, component: r.component,
        class_name: r.class_name, subject_name: r.subject_name, teacher_name: r.teacher_name,
        counts: { draft: 0, submitted: 0, approved: 0, returned: 0 }, marks: []
      };
      groups.push(g);
    }
    g.counts[r.status]++;
    g.marks.push({
      full_name: r.full_name, login_id: r.login_id,
      score: r.score, status: r.status, return_note: r.return_note
    });
  });
  res.json({ groups });
};

exports.approve = decideHandler('approved');
exports.sendBack = decideHandler('returned');