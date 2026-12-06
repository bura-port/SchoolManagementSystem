const db = require('../config/database');

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MAX_PERIODS = 8;

// The 8 period rows with their time labels (the same for every class)
function periods() {
  const labels = new Map(
    db.prepare('SELECT period, label FROM timetable_periods').all().map(r => [r.period, r.label])
  );
  return Array.from({ length: MAX_PERIODS }, (_, i) => ({ period: i + 1, label: labels.get(i + 1) || '' }));
}

// Which teacher teaches which subject in a class (from the Assignments page)
function teacherMap(classId) {
  const rows = db.prepare(`
    SELECT a.subject_id, t.full_name
    FROM assignments a JOIN teachers t ON t.user_id = a.teacher_id
    WHERE a.class_id = ?
  `).all(classId);
  return Object.fromEntries(rows.map(r => [r.subject_id, r.full_name]));
}

// ---------- Management ----------
exports.managementGet = (req, res) => {
  const classId = Number(req.query.classId);
  const cls = db.prepare('SELECT id, name FROM classes WHERE id = ?').get(classId);
  if (!cls) return res.status(400).json({ error: 'Choose a class' });
  res.json({
    class: cls,
    periods: periods(),
    subjects: db.prepare('SELECT id, name FROM subjects ORDER BY name').all(),
    teachers: teacherMap(classId),
    slots: db.prepare('SELECT day, period, subject_id FROM timetable_slots WHERE class_id = ? ORDER BY day, period').all(classId)
  });
};

exports.managementSave = (req, res) => {
  const body = req.body || {};
  const classId = Number(body.classId);
  const cls = db.prepare('SELECT id, name FROM classes WHERE id = ?').get(classId);
  if (!cls) return res.status(400).json({ error: 'Choose a class' });

  const subjectIds = new Set(db.prepare('SELECT id FROM subjects').all().map(s => s.id));
  const seen = new Set();
  const clean = [];
  for (const s of Array.isArray(body.slots) ? body.slots : []) {
    const day = Number(s.day);
    const period = Number(s.period);
    const subjectId = Number(s.subjectId);
    const valid = Number.isInteger(day) && day >= 1 && day <= 6 &&
      Number.isInteger(period) && period >= 1 && period <= MAX_PERIODS && subjectIds.has(subjectId);
    if (!valid) return res.status(400).json({ error: 'The timetable has an entry that is not valid.' });
    const key = day + '|' + period;
    if (seen.has(key)) return res.status(400).json({ error: 'A lesson appears twice in the same period.' });
    seen.add(key);
    clean.push({ day, period, subjectId });
  }

  // A teacher cannot be in two classes at the same time
  const teacherOf = db.prepare('SELECT teacher_id FROM assignments WHERE class_id = ? AND subject_id = ?');
  const clash = db.prepare(`
    SELECT c.name AS class_name
    FROM timetable_slots ts
    JOIN assignments a ON a.class_id = ts.class_id AND a.subject_id = ts.subject_id
    JOIN classes c ON c.id = ts.class_id
    WHERE ts.day = ? AND ts.period = ? AND ts.class_id != ? AND a.teacher_id = ?
  `);
  for (const s of clean) {
    const a = teacherOf.get(classId, s.subjectId);
    if (!a) continue;
    const other = clash.get(s.day, s.period, classId, a.teacher_id);
    if (other) {
      const teacher = db.prepare('SELECT full_name FROM teachers WHERE user_id = ?').get(a.teacher_id);
      return res.status(409).json({
        error: teacher.full_name + ' is already teaching ' + other.class_name + ' on ' +
          DAYS[s.day - 1] + ', period ' + s.period + '. Choose another time.'
      });
    }
  }

  const insert = db.prepare('INSERT INTO timetable_slots (class_id, day, period, subject_id) VALUES (?, ?, ?, ?)');
  const label = db.prepare(`
    INSERT INTO timetable_periods (period, label) VALUES (?, ?)
    ON CONFLICT(period) DO UPDATE SET label = excluded.label
  `);
  db.transaction(() => {
    db.prepare('DELETE FROM timetable_slots WHERE class_id = ?').run(classId);
    clean.forEach(s => insert.run(classId, s.day, s.period, s.subjectId));
    (Array.isArray(body.periods) ? body.periods : []).forEach(p => {
      const period = Number(p.period);
      if (Number.isInteger(period) && period >= 1 && period <= MAX_PERIODS) {
        label.run(period, String(p.label || '').trim().slice(0, 30));
      }
    });
  })();
  res.json({ ok: true });
};

// ---------- Teacher: the lessons of the logged-in teacher ----------
exports.teacherGet = (req, res) => {
  const slots = db.prepare(`
    SELECT ts.day, ts.period, c.name AS class_name, s.name AS subject_name
    FROM timetable_slots ts
    JOIN assignments a ON a.class_id = ts.class_id AND a.subject_id = ts.subject_id AND a.teacher_id = ?
    JOIN classes c ON c.id = ts.class_id
    JOIN subjects s ON s.id = ts.subject_id
    ORDER BY ts.day, ts.period
  `).all(req.session.user.id);
  res.json({ periods: periods(), slots });
};

// ---------- Student: the timetable of the student's class ----------
exports.studentGet = (req, res) => {
  const me = db.prepare(`
    SELECT s.class_id, c.name AS class_name
    FROM students s JOIN classes c ON c.id = s.class_id
    WHERE s.user_id = ?
  `).get(req.session.user.id);
  if (!me) return res.status(404).json({ error: 'Student not found' });

  const slots = db.prepare(`
    SELECT ts.day, ts.period, s.name AS subject_name, t.full_name AS teacher_name
    FROM timetable_slots ts
    JOIN subjects s ON s.id = ts.subject_id
    LEFT JOIN assignments a ON a.class_id = ts.class_id AND a.subject_id = ts.subject_id
    LEFT JOIN teachers t ON t.user_id = a.teacher_id
    WHERE ts.class_id = ?
    ORDER BY ts.day, ts.period
  `).all(me.class_id);
  res.json({ class_name: me.class_name, periods: periods(), slots });
};