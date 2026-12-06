const db = require('../config/database');

const AUDIENCES = ['all', 'teachers', 'students', 'public', 'applicants'];
const COLUMNS = 'id, title, body, audience, created_at';

// Teachers and students see what is meant for them, plus the public notices.
// Management sees everything.
exports.listForMe = (req, res) => {
  const role = req.session.user.role;
  if (role === 'management') {
    return res.json(db.prepare('SELECT ' + COLUMNS + ' FROM announcements ORDER BY id DESC LIMIT 100').all());
  }
  const own = role === 'teacher' ? 'teachers' : 'students';
  res.json(db.prepare(
    "SELECT " + COLUMNS + " FROM announcements WHERE audience IN ('all', 'public', ?) ORDER BY id DESC LIMIT 10"
  ).all(own));
};

// For the welcome page and the application page: no login needed
exports.publicList = (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(db.prepare(
    "SELECT " + COLUMNS + " FROM announcements WHERE audience IN ('public', 'applicants') ORDER BY id DESC LIMIT 20"
  ).all());
};

exports.create = (req, res) => {
  const title = String((req.body && req.body.title) || '').trim().slice(0, 100);
  const body = String((req.body && req.body.body) || '').trim().slice(0, 1000);
  const audience = String((req.body && req.body.audience) || 'all');
  if (title.length < 3) return res.status(400).json({ error: 'Enter a title (at least 3 characters).' });
  if (body.length < 3) return res.status(400).json({ error: 'Write the announcement.' });
  if (!AUDIENCES.includes(audience)) return res.status(400).json({ error: 'Choose who should see it.' });

  db.prepare('INSERT INTO announcements (title, body, audience, created_by) VALUES (?, ?, ?, ?)')
    .run(title, body, audience, req.session.user.id);
  res.status(201).json({ ok: true });
};

exports.remove = (req, res) => {
  db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
};