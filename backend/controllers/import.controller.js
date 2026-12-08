
const db = require('../config/database');
const Student = require('../models/student.model');

exports.importStudents = async (req, res, next) => {
  try {
    const rows = req.body && req.body.rows;

    if (!Array.isArray(rows) || !rows.length) {
      return res.status(400).json({
        error: 'There are no students to import.'
      });
    }

    if (rows.length > 500) {
      return res.status(400).json({
        error: 'Import at most 500 students at a time.'
      });
    }

    // Get available classes from MySQL.
    const classes = await db.all(
      'SELECT id, name FROM classes'
    );

    const byName = new Map(
      classes.map(c => [
        c.name.trim().toLowerCase(),
        c
      ])
    );

    const valid = [];
    const skipped = [];

    // Validate each imported row.
    rows.forEach((r, i) => {
      const fullName = String(
        (r && r.fullName) || ''
      ).replace(/\s+/g, ' ').trim();

      const cls = byName.get(
        String((r && r.className) || '')
          .trim()
          .toLowerCase()
      );

      if (fullName.length < 2 || fullName.length > 80) {
        skipped.push({
          row: i + 1,
          reason: 'The name must be 2 to 80 characters'
        });
      } else if (!cls) {
        skipped.push({
          row: i + 1,
          reason: 'Class not found'
        });
      } else {
        valid.push({
          fullName,
          cls
        });
      }
    });

    if (!valid.length) {
      return res.status(400).json({
        error: 'No valid rows to import.',
        skipped
      });
    }

    // All valid students are created in ONE transaction.
    // If one creation fails, all creations are rolled back.
    const created = await db.transaction(async (tx) => {
      const results = [];

      for (const student of valid) {
        const loginId = await Student.create(
          student.fullName,
          student.cls.id,
          tx
        );

        results.push({
          fullName: student.fullName,
          className: student.cls.name,
          loginId
        });
      }

      return results;
    });

    return res.status(201).json({
      created,
      skipped
    });

  } catch (error) {
    console.error('Student import failed:', error);

    return res.status(500).json({
      error: 'The import failed. Nothing was saved.'
    });
  }
};
