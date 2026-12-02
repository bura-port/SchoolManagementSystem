require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const db = require('./config/database');

const app = express();

// A restart ends every session, so every account is free again
db.prepare('UPDATE users SET active_session_id = NULL').run();

app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 2 }
}));

// Students and teachers: the session must be the account's one active session
function trackSession(req, res, next) {
  const user = req.session.user;
  if (!user || user.role === 'management') return next();

  const row = db.prepare('SELECT active_session_id, is_active FROM users WHERE id = ?').get(user.id);
  if (!row || !row.is_active || row.active_session_id !== req.sessionID) {
    return req.session.destroy(() => {
      if (req.path.startsWith('/api/')) {
        return res.status(401).json({ error: 'You were signed out. Please log in again.' });
      }
      res.redirect('/');
    });
  }

  db.prepare(
    "UPDATE users SET last_seen = datetime('now') WHERE id = ? AND (last_seen IS NULL OR last_seen < datetime('now', '-20 seconds'))"
  ).run(user.id);
  next();
}
app.use(trackSession);

function pageGuard(role) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user || (role && user.role !== role)) return res.redirect('/');
    if (role && user.mustChange) return res.redirect('/pages/shared/change-password.html');
    next();
  };
}

app.use('/pages/management', pageGuard('management'));
app.use('/pages/teacher', pageGuard('teacher'));
app.use('/pages/student', pageGuard('student'));
app.use('/pages/shared', pageGuard());

app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/management', require('./routes/management.routes'));
app.use('/api/student', require('./routes/student.routes'));
app.use('/api/teacher', require('./routes/teacher.routes'));

// Any error inside a route ends up here instead of hanging
app.use((err, req, res, next) => {
  console.error('ERROR', req.method, req.url, err);
  res.status(500).json({ error: 'Server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});