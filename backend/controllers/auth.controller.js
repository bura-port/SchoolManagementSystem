const bcrypt = require('bcryptjs');
const db = require('../config/database');
const limiter = require('../services/loginLimiter');

const HOME = {
  management: '/pages/management/dashboard.html',
  teacher: '/pages/teacher/my-classes.html',
  student: '/pages/student/results.html'
};
const CHANGE_PAGE = '/pages/shared/change-password.html';
const IDLE_MINUTES = 5;

const tooMany = (minutes) =>
  'Too many wrong passwords. Please wait ' + minutes + ' minute' + (minutes === 1 ? '' : 's') + ' and try again.';

exports.login = (req, res) => {
  const loginId = String((req.body && req.body.loginId) || '').trim().slice(0, 60);
  const password = String((req.body && req.body.password) || '');
  const keys = limiter.keysFor(loginId, limiter.clientIp(req));

  // Locked? Refuse before looking at the password
  const wait = limiter.minutesLeft(keys);
  if (wait) return res.status(429).json({ error: tooMany(wait) });

  const user = db
    .prepare('SELECT * FROM users WHERE login_id = ? AND is_active = 1')
    .get(loginId);

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    limiter.recordFailure(keys);
    const left = limiter.minutesLeft(keys);
    if (left) return res.status(429).json({ error: tooMany(left) });
    return res.status(401).json({ error: 'Incorrect ID or password' });
  }

  // Students and teachers can be logged in on one device at a time
  const oneDevice = user.role !== 'management';
  if (oneDevice) {
    const inUse = db.prepare(
      `SELECT 1 FROM users WHERE id = ? AND active_session_id IS NOT NULL
       AND last_seen >= datetime('now', ?)`
    ).get(user.id, '-' + IDLE_MINUTES + ' minutes');
    const sameBrowser = user.active_session_id && user.active_session_id === req.sessionID;
    if (inUse && !sameBrowser) {
      return res.status(409).json({
        error: 'This account is already logged in on another device. Log out there first, or try again in a few minutes.'
      });
    }
  }

  limiter.clear(keys[0].key); // a correct password resets the count

  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Login failed' });
    const mustChange = user.must_change_password === 1;
    req.session.user = { id: user.id, loginId: user.login_id, role: user.role, mustChange };
    if (oneDevice) {
      db.prepare("UPDATE users SET active_session_id = ?, last_seen = datetime('now') WHERE id = ?")
        .run(req.sessionID, user.id);
    }
    res.json({ role: user.role, redirect: mustChange ? CHANGE_PAGE : HOME[user.role] });
  });
};

exports.changePassword = (req, res) => {
  const current = String((req.body && req.body.currentPassword) || '');
  const newPassword = String((req.body && req.body.newPassword) || '');
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.user.id);

  if (!bcrypt.compareSync(current, user.password_hash)) {
    return res.status(400).json({ error: 'Your current password is incorrect' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'The new password must be at least 8 characters' });
  }
  if (newPassword === current) {
    return res.status(400).json({ error: 'The new password must be different from the current one' });
  }
  if (newPassword.toLowerCase() === String(process.env.DEFAULT_PASSWORD || '').toLowerCase()) {
    return res.status(400).json({ error: 'Choose your own password, not the default one' });
  }

  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?')
    .run(bcrypt.hashSync(newPassword, 10), user.id);
  req.session.user.mustChange = false;
  res.json({ redirect: HOME[user.role] });
};

exports.logout = (req, res) => {
  const user = req.session.user;
  if (user) {
    db.prepare('UPDATE users SET active_session_id = NULL WHERE id = ? AND active_session_id = ?')
      .run(user.id, req.sessionID);
  }
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ ok: true });
  });
};

exports.me = (req, res) => {
  res.json(req.session.user);
};