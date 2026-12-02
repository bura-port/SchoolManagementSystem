const db = require('../config/database');
const { canRegister } = require('../services/yearService');
const { isLastGrade } = require('../services/classService');

exports.list = (req, res) => {
  const rows = db.prepare(`
    SELECT r.id, r.status, r.note, r.created_at, r.decided_at,
           st.full_name, u.login_id,
           fc.name AS from_class, tc.name AS to_class, y.name AS year_name
    FROM promotion_requests r
    JOIN students st ON st.user_id = r.student_id
    JOIN users u ON u.id = r.student_id
    JOIN classes fc ON fc.id = r.from_class_id
    JOIN classes tc ON tc.id = r.to_class_id
    JOIN academic_years y ON y.id = r.academic_year_id
    ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC
  `).all();
  res.json(rows);
};

// Tells the manager whether students can register right now, and why
exports.status = (req, res) => {
  const year = db.prepare('SELECT id, name FROM academic_years WHERE is_current = 1').get();
  const pending = db.prepare("SELECT COUNT(*) AS n FROM promotion_requests WHERE status = 'pending'").get().n;

  if (!year) {
    return res.json({
      year: null, open: false, eligible: 0, pending,
      message: 'No academic year is current yet. Set a semester as current on the Academic terms page.'
    });
  }

  const students = db.prepare(`
    SELECT s.year_id, y.name AS year_name, c.name AS class_name,
           (SELECT r.status FROM promotion_requests r
            WHERE r.student_id = s.user_id AND r.academic_year_id = ?) AS request_status
    FROM students s
    JOIN classes c ON c.id = s.class_id
    LEFT JOIN academic_years y ON y.id = s.year_id
  `).all(year.id);

  // Grade 12 students finish school, so they are never offered registration
  const candidates = students.filter(s =>
    s.year_id !== year.id && canRegister(s.year_name, year.name) && !isLastGrade(s.class_name));
  const open = candidates.length > 0;
  const eligible = candidates.filter(s => !s.request_status || s.request_status === 'rejected').length;

  res.json({
    year: year.name, open, eligible, pending,
    message: open
      ? 'Registration is OPEN for ' + year.name + '. ' + eligible + ' student(s) can still send a request (to the next grade only).'
      : 'Registration is CLOSED. It opens for a student when you set a semester of the academic year after their current one as current (Academic terms page). Grade 12 students are not offered registration.'
  });
};

// Moves the student to the requested class for that year. The student ID never changes.
const approveOne = db.transaction((id) => {
  const r = db.prepare("SELECT * FROM promotion_requests WHERE id = ? AND status = 'pending'").get(id);
  if (!r) return false;
  db.prepare('UPDATE students SET class_id = ?, year_id = ? WHERE user_id = ?')
    .run(r.to_class_id, r.academic_year_id, r.student_id);
  db.prepare(`
    INSERT INTO enrollments (student_id, academic_year_id, class_id) VALUES (?, ?, ?)
    ON CONFLICT(student_id, academic_year_id) DO UPDATE SET class_id = excluded.class_id
  `).run(r.student_id, r.academic_year_id, r.to_class_id);
  db.prepare("UPDATE promotion_requests SET status = 'approved', decided_at = datetime('now') WHERE id = ?")
    .run(id);
  return true;
});

exports.approve = (req, res) => {
  if (!approveOne(Number(req.params.id))) {
    return res.status(404).json({ error: 'Request not found or already decided' });
  }
  res.json({ ok: true });
};

exports.approveAll = (req, res) => {
  const pending = db.prepare("SELECT id FROM promotion_requests WHERE status = 'pending'").all();
  let count = 0;
  pending.forEach(r => { if (approveOne(r.id)) count++; });
  res.json({ count });
};

exports.reject = (req, res) => {
  const note = String((req.body && req.body.note) || '').trim().slice(0, 200) || null;
  const result = db.prepare(
    "UPDATE promotion_requests SET status = 'rejected', note = ?, decided_at = datetime('now') WHERE id = ? AND status = 'pending'"
  ).run(note, Number(req.params.id));
  if (!result.changes) {
    return res.status(404).json({ error: 'Request not found or already decided' });
  }
  res.json({ ok: true });
};