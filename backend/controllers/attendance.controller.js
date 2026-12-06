const db = require('../config/database');
const marks = require('../services/markService');

const STATUSES = ['present', 'absent', 'late', 'excused'];

function pad(n) { return String(n).padStart(2, '0'); }
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Students of the class registered for the academic year of the current semester
function roster(classId) {
  const semester = marks.currentSemester();
  if (!semester) return null;
  return db.prepare(`
    SELECT st.user_id AS student_id, st.full_name, u.login_id
    FROM semesters sem
    JOIN enrollments e ON e.academic_year_id = sem.academic_year_id AND e.class_id = ?
    JOIN students st ON st.user_id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE sem.id = ? AND u.is_active = 1
    ORDER BY st.full_name
  `).all(classId, semester.id);
}

// ---------- Teacher ----------
exports.teacherSheet = (req, res) => {
  const a = marks.getAssignment(req.session.user.id, Number(req.params.assignmentId));
  if (!a) return res.status(404).json({ error: 'Class not found' });
  const date = validDate(req.query.date) ? req.query.date : today();
  const students = roster(a.class_id);
  if (!students) {
    return res.status(409).json({ error: 'No semester is open. Ask management to set the current semester.' });
  }

  const existing = new Map(
    db.prepare('SELECT student_id, status FROM attendance WHERE subject_id = ? AND class_id = ? AND date = ?')
      .all(a.subject_id, a.class_id, date)
      .map(r => [r.student_id, r.status])
  );
  res.json({
    class_name: a.class_name,
    subject_name: a.subject_name,
    date,
    students: students.map(s => ({ ...s, status: existing.get(s.student_id) || null }))
  });
};

exports.teacherSave = (req, res) => {
  const teacherId = req.session.user.id;
  const a = marks.getAssignment(teacherId, Number(req.params.assignmentId));
  if (!a) return res.status(404).json({ error: 'Class not found' });

  const date = String((req.body && req.body.date) || '');
  if (!validDate(date)) return res.status(400).json({ error: 'Choose a valid date.' });
  if (date > today()) return res.status(400).json({ error: 'You cannot mark attendance for a future date.' });

  const students = roster(a.class_id);
  if (!students) return res.status(409).json({ error: 'No semester is open.' });
  const allowed = new Set(students.map(s => s.student_id));
  const entries = Array.isArray(req.body.entries) ? req.body.entries : [];

  const upsert = db.prepare(`
    INSERT INTO attendance (student_id, subject_id, class_id, date, status, marked_by)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, subject_id, date)
    DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, class_id = excluded.class_id
  `);
  let saved = 0;
  db.transaction(() => {
    entries.forEach(e => {
      const id = Number(e.studentId);
      if (!allowed.has(id) || !STATUSES.includes(e.status)) return;
      upsert.run(id, a.subject_id, a.class_id, date, e.status, teacherId);
      saved++;
    });
  })();
  res.json({ saved });
};

// ---------- Student: the student's own attendance ----------
exports.studentSummary = (req, res) => {
  const rows = db.prepare(`
    SELECT a.date, a.status, sub.name AS subject
    FROM attendance a JOIN subjects sub ON sub.id = a.subject_id
    WHERE a.student_id = ?
    ORDER BY a.date DESC
  `).all(req.session.user.id);

  const totals = { present: 0, absent: 0, late: 0, excused: 0 };
  const bySubject = new Map();
  rows.forEach(r => {
    totals[r.status]++;
    if (!bySubject.has(r.subject)) {
      bySubject.set(r.subject, { name: r.subject, present: 0, absent: 0, late: 0, excused: 0 });
    }
    bySubject.get(r.subject)[r.status]++;
  });

  // Excused days are not counted against the student
  const counted = rows.length - totals.excused;
  const percent = counted > 0 ? Math.round(((totals.present + totals.late) / counted) * 100) : 100;

  res.json({
    total: rows.length,
    ...totals,
    percent,
    subjects: [...bySubject.values()].sort((a, b) => a.name.localeCompare(b.name)),
    recent: rows.filter(r => r.status === 'absent' || r.status === 'late').slice(0, 10)
  });
};

// ---------- Management: a class summary for a date range ----------
exports.managementSummary = (req, res) => {
  const cls = db.prepare('SELECT id, name FROM classes WHERE id = ?').get(Number(req.query.classId));
  if (!cls) return res.status(400).json({ error: 'Choose a class' });

  const to = validDate(req.query.to) ? req.query.to : today();
  const from = validDate(req.query.from)
    ? req.query.from
    : new Date(Date.parse(to + 'T00:00:00Z') - 30 * 86400000).toISOString().slice(0, 10);

  const counted = db.prepare(`
    SELECT a.student_id, st.full_name, u.login_id,
           SUM(a.status = 'present') AS present, SUM(a.status = 'absent') AS absent,
           SUM(a.status = 'late') AS late, SUM(a.status = 'excused') AS excused
    FROM attendance a
    JOIN students st ON st.user_id = a.student_id
    JOIN users u ON u.id = a.student_id
    WHERE a.class_id = ? AND a.date BETWEEN ? AND ?
    GROUP BY a.student_id
  `).all(cls.id, from, to);

  const byId = new Map(counted.map(r => [r.student_id, r]));
  (roster(cls.id) || []).forEach(s => {
    if (!byId.has(s.student_id)) {
      byId.set(s.student_id, { ...s, present: 0, absent: 0, late: 0, excused: 0 });
    }
  });

  const rows = [...byId.values()].map(r => {
    const base = r.present + r.absent + r.late;
    return { ...r, percent: base > 0 ? Math.round(((r.present + r.late) / base) * 100) : null };
  }).sort((a, b) => a.full_name.localeCompare(b.full_name));

  const days = db.prepare(
    'SELECT COUNT(DISTINCT date) AS n FROM attendance WHERE class_id = ? AND date BETWEEN ? AND ?'
  ).get(cls.id, from, to).n;

  res.json({ class: cls, from, to, days, rows });
};