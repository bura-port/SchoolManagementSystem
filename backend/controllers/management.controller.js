const db = require('../config/database');
const Class = require('../models/class.model');
const Subject = require('../models/subject.model');
const Teacher = require('../models/teacher.model');
const Student = require('../models/student.model');
const Assignment = require('../models/assignment.model');
const Term = require('../models/term.model');
const User = require('../models/user.model');

/* ---------- shared helpers ---------- */

function cleanName(value) {
  const name = String(value || '').trim();
  return name.length >= 1 && name.length <= 50 ? name : null;
}

function cleanPerson(body) {
  const fullName = String(body.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 80) {
    return { error: 'Enter the full name (2 to 80 characters)' };
  }
  return { fullName };
}

function sendError(res, err) {
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ error: 'That name already exists' });
  }
  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(409).json({ error: 'It is in use and cannot be deleted' });
  }
  console.error(err);
  res.status(500).json({ error: 'Server error' });
}

/* ---------- classes and subjects ---------- */

function makeHandlers(Model) {
  return {
    list: (req, res) => res.json(Model.all()),
    add: (req, res) => {
      const name = cleanName(req.body.name);
      if (!name) return res.status(400).json({ error: 'Enter a name (1 to 50 characters)' });
      try {
        Model.create(name);
        res.status(201).json({ ok: true });
      } catch (err) { sendError(res, err); }
    },
    remove: (req, res) => {
      try {
        Model.remove(Number(req.params.id));
        res.json({ ok: true });
      } catch (err) { sendError(res, err); }
    }
  };
}

exports.classes = makeHandlers(Class);
exports.subjects = makeHandlers(Subject);

/* ---------- teachers ---------- */

exports.teachers = {
  list: (req, res) => res.json(Teacher.all()),
  add: (req, res) => {
    const p = cleanPerson(req.body);
    if (p.error) return res.status(400).json({ error: p.error });
    try {
      const loginId = Teacher.create(p.fullName);
      res.status(201).json({ loginId });
    } catch (err) { sendError(res, err); }
  },
  setActive: (req, res) => {
    Teacher.setActive(Number(req.params.id), Boolean(req.body.active));
    res.json({ ok: true });
  }
};

/* ---------- students ---------- */

function validClass(value) {
  const classId = Number(value);
  return Class.all().some(c => c.id === classId) ? classId : null;
}

exports.students = {
  list: (req, res) => res.json(Student.all()),
  add: (req, res) => {
    const p = cleanPerson(req.body);
    if (p.error) return res.status(400).json({ error: p.error });
    const classId = validClass(req.body.classId);
    if (!classId) return res.status(400).json({ error: 'Choose a class' });
    try {
      const loginId = Student.create(p.fullName, classId);
      res.status(201).json({ loginId });
    } catch (err) { sendError(res, err); }
  },
  setActive: (req, res) => {
    Student.setActive(Number(req.params.id), Boolean(req.body.active));
    res.json({ ok: true });
  },
  setClass: (req, res) => {
    const classId = validClass(req.body.classId);
    if (!classId) return res.status(400).json({ error: 'Choose a class' });
    Student.setClass(Number(req.params.id), classId);
    res.json({ ok: true });
  }
};

/* ---------- password reset (back to the default password) ---------- */

exports.resetPassword = (req, res) => {
  if (!User.resetToDefault(Number(req.params.id))) {
    return res.status(404).json({ error: 'Teacher or student not found' });
  }
  res.json({ ok: true });
};

/* ---------- dashboard numbers ---------- */

exports.stats = (req, res) => {
  const count = (sql) => db.prepare(sql).get().n;
  res.json({
    students: {
      total: count('SELECT COUNT(*) AS n FROM students'),
      active: count('SELECT COUNT(*) AS n FROM students s JOIN users u ON u.id = s.user_id WHERE u.is_active = 1')
    },
    teachers: {
      total: count('SELECT COUNT(*) AS n FROM teachers'),
      active: count('SELECT COUNT(*) AS n FROM teachers t JOIN users u ON u.id = t.user_id WHERE u.is_active = 1')
    },
    classes: count('SELECT COUNT(*) AS n FROM classes'),
    subjects: count('SELECT COUNT(*) AS n FROM subjects'),
    assignments: count('SELECT COUNT(*) AS n FROM assignments'),
    perClass: db.prepare(`
      SELECT c.name, COUNT(s.user_id) AS count
      FROM classes c LEFT JOIN students s ON s.class_id = c.id
      GROUP BY c.id ORDER BY c.name
    `).all()
  });
};

/* ---------- teacher assignments ---------- */

exports.assignments = {
  list: (req, res) => res.json(Assignment.all()),
  add: (req, res) => {
    const teacherId = Number(req.body.teacherId);
    const classId = Number(req.body.classId);
    const subjectId = Number(req.body.subjectId);

    const teacher = db.prepare(
      "SELECT 1 FROM users WHERE id = ? AND role = 'teacher' AND is_active = 1"
    ).get(teacherId);
    if (!teacher) return res.status(400).json({ error: 'Choose an active teacher' });
    if (!Class.all().some(c => c.id === classId)) {
      return res.status(400).json({ error: 'Choose a class' });
    }
    if (!Subject.all().some(s => s.id === subjectId)) {
      return res.status(400).json({ error: 'Choose a subject' });
    }

    try {
      Assignment.create(teacherId, classId, subjectId);
      res.status(201).json({ ok: true });
    } catch (err) {
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return res.status(409).json({ error: 'That class and subject already has a teacher' });
      }
      sendError(res, err);
    }
  },
  remove: (req, res) => {
    Assignment.remove(Number(req.params.id));
    res.json({ ok: true });
  }
};

/* ---------- academic years and semesters ---------- */

exports.terms = {
  list: (req, res) => res.json({ years: Term.years(), semesters: Term.semesters() }),
  addYear: (req, res) => {
    const name = cleanName(req.body.name);
    if (!name) return res.status(400).json({ error: 'Enter a name, e.g. 2026/2027' });
    try {
      Term.createYear(name);
      res.status(201).json({ ok: true });
    } catch (err) { sendError(res, err); }
  },
  addSemester: (req, res) => {
    const name = cleanName(req.body.name);
    const yearId = Number(req.body.yearId);
    if (!name) return res.status(400).json({ error: 'Enter a semester name, e.g. Semester 1' });
    if (!Term.years().some(y => y.id === yearId)) {
      return res.status(400).json({ error: 'Choose an academic year' });
    }
    try {
      Term.createSemester(yearId, name);
      res.status(201).json({ ok: true });
    } catch (err) { sendError(res, err); }
  },
  setCurrent: (req, res) => {
    if (!Term.setCurrent(Number(req.params.id))) {
      return res.status(404).json({ error: 'Semester not found' });
    }
    res.json({ ok: true });
  },
  removeSemester: (req, res) => {
    try {
      Term.removeSemester(Number(req.params.id));
      res.json({ ok: true });
    } catch (err) { sendError(res, err); }
  },
  removeYear: (req, res) => {
    try {
      Term.removeYear(Number(req.params.id));
      res.json({ ok: true });
    } catch (err) { sendError(res, err); }
  }
};

/* ---------- marks approval ---------- */

function submittedInGroup(semesterId, classId, subjectId) {
  return db.prepare(`
    SELECT m.id FROM marks m
    JOIN students st ON st.user_id = m.student_id
    WHERE m.semester_id = ? AND m.subject_id = ? AND st.class_id = ? AND m.status = 'submitted'
  `).all(semesterId, subjectId, classId).map(r => r.id);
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
    const note = String(req.body.note || '').trim().slice(0, 200);
    if (status === 'returned' && !note) {
      return res.status(400).json({ error: 'Write a note telling the teacher what to correct' });
    }
    const ids = submittedInGroup(semesterId, classId, subjectId);
    if (!ids.length) return res.status(400).json({ error: 'There are no submitted marks to review' });
    decide(req.session.user.id, ids, status, status === 'returned' ? note : null);
    res.json({ count: ids.length });
  };
}

exports.marks = {
  list: (req, res) => {
    const current = db.prepare('SELECT id FROM semesters WHERE is_current = 1').get();
    const semesterId = Number(req.query.semesterId) || (current && current.id);
    if (!semesterId) return res.json({ groups: [] });

    const rows = db.prepare(`
      SELECT m.id, m.score, m.status, m.return_note,
             st.full_name, u.login_id, st.class_id, m.subject_id,
             c.name AS class_name, sub.name AS subject_name, t.full_name AS teacher_name
      FROM marks m
      JOIN students st ON st.user_id = m.student_id
      JOIN users u ON u.id = m.student_id
      JOIN classes c ON c.id = st.class_id
      JOIN subjects sub ON sub.id = m.subject_id
      LEFT JOIN assignments a ON a.class_id = st.class_id AND a.subject_id = m.subject_id
      LEFT JOIN teachers t ON t.user_id = a.teacher_id
      WHERE m.semester_id = ?
      ORDER BY c.name, sub.name, st.full_name
    `).all(semesterId);

    const groups = [];
    rows.forEach(r => {
      let g = groups.find(x => x.class_id === r.class_id && x.subject_id === r.subject_id);
      if (!g) {
        g = {
          semester_id: semesterId, class_id: r.class_id, subject_id: r.subject_id,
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
  },
  approve: decideHandler('approved'),
  sendBack: decideHandler('returned')
};