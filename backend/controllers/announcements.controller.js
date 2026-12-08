
const db = require('../config/database');

const AUDIENCES = ['all', 'teachers', 'students', 'public', 'applicants'];
const COLUMNS = 'id, title, body, audience, created_at';

// Teachers and students see announcements intended for them.
// Management sees all announcements.
exports.listForMe = async (req, res, next) => {
  try {
    const role = req.session.user.role;

    if (role === 'management') {
      const rows = await db.all(
        `SELECT ${COLUMNS}
         FROM announcements
         ORDER BY id DESC
         LIMIT 100`
      );

      return res.json(rows);
    }

    const own = role === 'teacher' ? 'teachers' : 'students';

    const rows = await db.all(
      `SELECT ${COLUMNS}
       FROM announcements
       WHERE audience IN ('all', 'public', ?)
       ORDER BY id DESC
       LIMIT 10`,
      [own]
    );

    return res.json(rows);
  } catch (error) {
    next(error);
  }
};

// Public announcements: no login required
exports.publicList = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');

    const rows = await db.all(
      `SELECT ${COLUMNS}
       FROM announcements
       WHERE audience IN ('public', 'applicants')
       ORDER BY id DESC
       LIMIT 20`
    );

    return res.json(rows);
  } catch (error) {
    next(error);
  }
};

// Create announcement
exports.create = async (req, res, next) => {
  try {
    const title = String(
      (req.body && req.body.title) || ''
    ).trim().slice(0, 100);

    const body = String(
      (req.body && req.body.body) || ''
    ).trim().slice(0, 1000);

    const audience = String(
      (req.body && req.body.audience) || 'all'
    );

    if (title.length < 3) {
      return res.status(400).json({
        error: 'Enter a title (at least 3 characters).'
      });
    }

    if (body.length < 3) {
      return res.status(400).json({
        error: 'Write the announcement.'
      });
    }

    if (!AUDIENCES.includes(audience)) {
      return res.status(400).json({
        error: 'Choose who should see it.'
      });
    }

    await db.run(
      `INSERT INTO announcements
        (title, body, audience, created_by)
       VALUES (?, ?, ?, ?)`,
      [title, body, audience, req.session.user.id]
    );

    return res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
};

// Delete announcement
exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid announcement ID.'
      });
    }

    await db.run(
      'DELETE FROM announcements WHERE id = ?',
      [id]
    );

    return res.json({ ok: true });
  } catch (error) {
    next(error);
  }
};
