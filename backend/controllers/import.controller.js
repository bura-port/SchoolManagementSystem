const db = require('../config/database');
const Student = require('../models/student.model');

exports.importStudents = (req, res) => {
  const rows = req.body && req.body.rows;
  if (!Array.isArray(rows) || !rows.length) {
    return res.status(400).json({ error: 'There are no students to import.' });
  }
  if (rows.length > 500) {
    return res.status(400).json({ error: 'Import at most 500 students at a time.' });
  }

  const classes = db.prepare('SELECT id, name FROM classes').all();
  const byName = new Map(classes.map(c => [c.name.trim().toLowerCase(), c]));

  const valid = [];
  const skipped = [];
  rows.forEach((r, i) => {
    const fullName = String((r && r.fullName) || '').replace(/\s+/g, ' ').trim();
    const cls = byName.get(String((r && r.className) || '').trim().toLowerCase());
    if (fullName.length < 2 || fullName.length > 80) {
      skipped.push({ row: i + 1, reason: 'The name must be 2 to 80 characters' });
    } else if (!cls) {
      skipped.push({ row: i + 1, reason: 'Class not found' });
    } else {
      valid.push({ fullName, cls });
    }
  });
  if (!valid.length) {
    return res.status(400).json({ error: 'No valid rows to import.', skipped });
  }

  let created;
  try {
    // All valid students are registered together, or none at all
    created = db.transaction(() => valid.map(v => ({
      fullName: v.fullName,
      className: v.cls.name,
      loginId: Student.create(v.fullName, v.cls.id)
    })))();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'The import failed. Nothing was saved.' });
  }
  res.status(201).json({ created, skipped });
};