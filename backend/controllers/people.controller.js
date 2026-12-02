const db = require('../config/database');
const Teacher = require('../models/teacher.model');
const Student = require('../models/student.model');

exports.removeTeacher = (req, res) => {
  const id = Number(req.params.id);
  if (Teacher.inUse(id)) {
    return res.status(409).json({
      error: 'This teacher has marks on record, so they cannot be deleted. Use Deactivate instead.'
    });
  }
  if (!Teacher.remove(id)) return res.status(404).json({ error: 'Teacher not found' });
  res.json({ ok: true });
};

exports.removeStudent = (req, res) => {
  if (!Student.remove(Number(req.params.id))) {
    return res.status(404).json({ error: 'Student not found' });
  }
  res.json({ ok: true });
};

// Students of one academic year (others are hidden, not deleted)
exports.listStudents = (req, res) => {
  const yearId = Number(req.query.yearId) || null;
  res.json(Student.all(yearId));
};

exports.moveStudent = (req, res) => {
  const id = Number(req.params.id);
  const classId = Number((req.body && req.body.classId) || 0);
  const yearId = Number((req.body && req.body.yearId) || 0) || null;

  if (!db.prepare('SELECT 1 FROM classes WHERE id = ?').get(classId)) {
    return res.status(400).json({ error: 'Choose a class' });
  }
  if (yearId && !db.prepare(
    'SELECT 1 FROM enrollments WHERE student_id = ? AND academic_year_id = ?'
  ).get(id, yearId)) {
    return res.status(404).json({ error: 'That student is not registered in this academic year' });
  }
  if (!Student.moveClass(id, classId, yearId)) {
    return res.status(404).json({ error: 'Student not found' });
  }
  res.json({ ok: true });
};