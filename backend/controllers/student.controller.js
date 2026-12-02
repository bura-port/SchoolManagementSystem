const db = require('../config/database');
const { gradeFor } = require('../services/gradeService');
const { canRegister } = require('../services/yearService');
const { MAX_GRADE, classNumber, targetClasses } = require('../services/classService');
const ranks = require('../services/rankService');

function currentYear() {
  return db.prepare('SELECT id, name FROM academic_years WHERE is_current = 1').get();
}

function studentInfo(id) {
  return db.prepare(`
    SELECT s.class_id, s.year_id, c.name AS class_name, y.name AS year_name
    FROM students s
    JOIN classes c ON c.id = s.class_id
    LEFT JOIN academic_years y ON y.id = s.year_id
    WHERE s.user_id = ?
  `).get(id);
}

exports.me = (req, res) => {
  const row = db.prepare(`
    SELECT s.full_name, u.login_id, c.name AS class_name
    FROM students s
    JOIN users u ON u.id = s.user_id
    JOIN classes c ON c.id = s.class_id
    WHERE s.user_id = ?
  `).get(req.session.user.id);
  res.json(row);
};

// Each part (assignment, mid-exam, final exam) is shown once management approves it.
// The total and grade appear when all three parts of a subject are approved.
exports.results = (req, res) => {
  const studentId = req.session.user.id;
  const rows = db.prepare(`
    SELECT sem.id AS semester_id, sem.name AS semester_name, y.id AS year_id, y.name AS year_name,
           sub.id AS subject_id, sub.name AS subject_name, m.component, m.score
    FROM marks m
    JOIN semesters sem ON sem.id = m.semester_id
    JOIN academic_years y ON y.id = sem.academic_year_id
    JOIN subjects sub ON sub.id = m.subject_id
    WHERE m.student_id = ? AND m.status = 'approved'
    ORDER BY y.name DESC, sem.name, sub.name
  `).all(studentId);

  const semesters = [];
  rows.forEach(r => {
    let sem = semesters.find(s => s.id === r.semester_id);
    if (!sem) {
      sem = { id: r.semester_id, name: r.semester_name, year_id: r.year_id, year: r.year_name, subjects: [] };
      semesters.push(sem);
    }
    let sub = sem.subjects.find(x => x.id === r.subject_id);
    if (!sub) {
      sub = { id: r.subject_id, name: r.subject_name, assignment: null, mid: null, final: null };
      sem.subjects.push(sub);
    }
    sub[r.component] = r.score;
  });

  // The class the student was in during that academic year
  const classFor = (yearId) => {
    const e = db.prepare('SELECT class_id FROM enrollments WHERE student_id = ? AND academic_year_id = ?')
      .get(studentId, yearId);
    return e ? e.class_id : db.prepare('SELECT class_id FROM students WHERE user_id = ?').get(studentId).class_id;
  };

  semesters.forEach(s => {
    let complete = 0;
    let sum = 0;
    s.subjects.forEach(sub => {
      sub.total = Math.round(((sub.assignment || 0) + (sub.mid || 0) + (sub.final || 0)) * 100) / 100;
      sub.complete = sub.assignment !== null && sub.mid !== null && sub.final !== null;
      sub.grade = sub.complete ? gradeFor(sub.total) : null;
      if (sub.complete) { complete++; sum += sub.total; }
    });
    s.average = complete ? Math.round((sum / complete) * 10) / 10 : null;
    s.grade = complete ? gradeFor(s.average) : null;

    const ranking = ranks.semesterRanking(classFor(s.year_id), s.id);
    const mine = ranking && ranking.ranked.find(r => r.student_id === studentId);
    s.rank = mine ? { position: mine.rank, of: ranking.ranked.length } : null;
  });

  // Academic years where both semesters are complete
  const years = [];
  semesters.forEach(s => {
    if (!years.find(y => y.id === s.year_id)) years.push({ id: s.year_id, name: s.year });
  });
  years.forEach(y => {
    const r = ranks.yearRanking(classFor(y.id), y.id);
    const mine = r.ranked.find(x => x.student_id === studentId);
    y.average = mine ? mine.average : null;
    y.rank = mine ? { position: mine.rank, of: r.ranked.length } : null;
  });

  res.json({ semesters, years: years.filter(y => y.rank) });
};

// What the student sees about "Register for the next class"
exports.nextClass = (req, res) => {
  const studentId = req.session.user.id;
  const year = currentYear();
  const me = studentInfo(studentId);
  const grade = classNumber(me.class_name);
  const finished = grade !== null && grade >= MAX_GRADE;
  const classes = targetClasses(me.class_name, db.prepare('SELECT id, name FROM classes').all());

  // Grade 12 students finish school: nothing is shown to them
  if (!year || finished) {
    return res.json({
      year: year || null, registered: false, eligible: false, finished,
      currentClass: me.class_name, classes: [], request: null, nextGrade: null
    });
  }

  const request = db.prepare(`
    SELECT r.status, r.note, c.name AS to_class
    FROM promotion_requests r JOIN classes c ON c.id = r.to_class_id
    WHERE r.student_id = ? AND r.academic_year_id = ?
  `).get(studentId, year.id);

  const registered = me.year_id === year.id;
  const open = !registered && canRegister(me.year_name, year.name);
  const eligible = open && classes.length > 0 && (!request || request.status === 'rejected');
  res.json({
    year, registered, open, eligible, finished: false,
    noClasses: open && classes.length === 0 && !request,
    nextGrade: grade === null ? null : grade + 1,
    currentClass: me.class_name, classes, request: request || null
  });
};

exports.requestNextClass = (req, res) => {
  const studentId = req.session.user.id;
  const classId = Number((req.body && req.body.classId) || 0);
  const year = currentYear();
  if (!year) {
    return res.status(409).json({ error: 'Registration is not open yet.' });
  }

  const me = studentInfo(studentId);
  const grade = classNumber(me.class_name);
  if (grade !== null && grade >= MAX_GRADE) {
    return res.status(409).json({ error: 'Grade ' + MAX_GRADE + ' is the last grade, so there is no next class.' });
  }
  if (me.year_id === year.id) {
    return res.status(409).json({ error: 'You are already registered for this academic year.' });
  }
  if (!canRegister(me.year_name, year.name)) {
    return res.status(409).json({ error: 'Registration is not open for you yet. It opens for the next academic year after yours.' });
  }

  const allowed = targetClasses(me.class_name, db.prepare('SELECT id, name FROM classes').all());
  if (!allowed.some(c => c.id === classId)) {
    return res.status(400).json({ error: 'You can only apply for a class of the next grade.' });
  }

  const existing = db.prepare(
    'SELECT id, status FROM promotion_requests WHERE student_id = ? AND academic_year_id = ?'
  ).get(studentId, year.id);
  if (existing && existing.status !== 'rejected') {
    return res.status(409).json({ error: 'You already sent a request for this academic year.' });
  }

  if (existing) {
    db.prepare(
      `UPDATE promotion_requests
       SET to_class_id = ?, from_class_id = ?, status = 'pending', note = NULL,
           created_at = datetime('now'), decided_at = NULL
       WHERE id = ?`
    ).run(classId, me.class_id, existing.id);
  } else {
    db.prepare(
      `INSERT INTO promotion_requests (student_id, from_class_id, to_class_id, academic_year_id)
       VALUES (?, ?, ?, ?)`
    ).run(studentId, me.class_id, classId, year.id);
  }
  res.json({ ok: true });
};