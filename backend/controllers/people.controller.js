
const db = require('../config/database');
const Teacher = require('../models/teacher.model');
const Student = require('../models/student.model');

exports.removeTeacher = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (await Teacher.inUse(id)) {
      return res.status(409).json({
        error: 'This teacher has marks on record, so they cannot be deleted. Use Deactivate instead.'
      });
    }

    if (!(await Teacher.remove(id))) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Remove teacher error:', error);
    res.status(500).json({ error: 'Failed to remove teacher' });
  }
};

exports.removeStudent = async (req, res) => {
  try {
    if (!(await Student.remove(Number(req.params.id)))) {
      return res.status(404).json({ error: 'Student not found' });
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Remove student error:', error);
    res.status(500).json({ error: 'Failed to remove student' });
  }
};

// Students of one academic year (others are hidden, not deleted)
exports.listStudents = async (req, res) => {
  try {
    const yearId = Number(req.query.yearId) || null;
    const students = await Student.all(yearId);

    res.json(students);
  } catch (error) {
    console.error('List students error:', error);
    res.status(500).json({ error: 'Failed to load students' });
  }
};

exports.moveStudent = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const classId = Number((req.body && req.body.classId) || 0);
    const yearId = Number((req.body && req.body.yearId) || 0) || null;

    if (!classId) {
      return res.status(400).json({ error: 'Choose a class' });
    }

    const classExists = await db.get(
      'SELECT 1 FROM classes WHERE id = ?',
      [classId]
    );

    if (!classExists) {
      return res.status(400).json({ error: 'Choose a class' });
    }

    if (yearId) {
      const enrollment = await db.get(
        `SELECT 1
         FROM enrollments
         WHERE student_id = ? AND academic_year_id = ?`,
        [id, yearId]
      );

      if (!enrollment) {
        return res.status(404).json({
          error: 'That student is not registered in this academic year'
        });
      }
    }

    if (!(await Student.moveClass(id, classId, yearId))) {
      return res.status(404).json({ error: 'Student not found' });
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Move student error:', error);
    res.status(500).json({ error: 'Failed to move student' });
  }
};
