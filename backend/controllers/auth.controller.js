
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

// bcrypt only reads the first 72 bytes of a password.
const MAX_PASSWORD_BYTES = 72;

// Compared against when the login ID does not exist, so a wrong ID and a
// wrong password take the same time (nobody can discover which IDs exist).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-for-timing', 10);

// Passwords that are far too easy to guess.
const WEAK_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111',
  '00000000', 'password', 'password1', 'qwertyui', 'abcd1234',
  'iloveyou', 'school123', 'student123', 'teacher123', 'admin123'
]);

const tooMany = (minutes) =>
  'Too many wrong passwords. Please wait ' +
  minutes +
  ' minute' +
  (minutes === 1 ? '' : 's') +
  ' and try again.';

const serverError = (res, error) => {
  console.error('Authentication error:', error);

  if (!res.headersSent) {
    res.status(500).json({
      error: 'An internal server error occurred'
    });
  }
};

// LOGIN
exports.login = async (req, res) => {
  try {
    const loginId = String(
      (req.body && req.body.loginId) || ''
    ).trim().slice(0, 60);

    const password = String(
      (req.body && req.body.password) || ''
    );

    const keys = limiter.keysFor(
      loginId,
      limiter.clientIp(req)
    );

    // Check whether this account/IP combination is locked.
    const wait = await limiter.minutesLeft(keys);

    if (wait) {
      return res.status(429).json({
        error: tooMany(wait)
      });
    }

    // Find active user.
    const user = await db.get(
      `SELECT *
       FROM users
       WHERE login_id = ? AND is_active = 1`,
      [loginId]
    );

    // Verify password.
    const hashMatches = await bcrypt.compare(
      password,
      user ? user.password_hash : DUMMY_HASH
    );

    const passwordCorrect = Boolean(user) && hashMatches;

    if (!passwordCorrect) {
      await limiter.recordFailure(keys);

      const left = await limiter.minutesLeft(keys);

      if (left) {
        return res.status(429).json({
          error: tooMany(left)
        });
      }

      return res.status(401).json({
        error: 'Incorrect ID or password'
      });
    }

    // Students and teachers can log in on one device at a time.
    const oneDevice = user.role !== 'management';

    if (oneDevice) {
      const cutoff = new Date(
        Date.now() - IDLE_MINUTES * 60 * 1000
      );

      const inUse = await db.get(
        `SELECT 1
         FROM users
         WHERE id = ?
           AND active_session_id IS NOT NULL
           AND last_seen >= ?`,
        [user.id, cutoff]
      );

      const sameBrowser =
        user.active_session_id &&
        user.active_session_id === req.sessionID;

      if (inUse && !sameBrowser) {
        return res.status(409).json({
          error: 'This account is already logged in on another device. Log out there first, or try again in a few minutes.'
        });
      }
    }

    // Correct password resets the account-specific failure count.
    await limiter.clear(keys[0].key);

    // Regenerate session.
    await new Promise((resolve, reject) => {
      req.session.regenerate((err) => {
        if (err) {
          return reject(err);
        }

        resolve();
      });
    });

    const mustChange =
      Number(user.must_change_password) === 1 ||
      user.must_change_password === true;

    req.session.user = {
      id: user.id,
      loginId: user.login_id,
      role: user.role,
      mustChange
    };

    // Save active session for students and teachers.
    if (oneDevice) {
      await db.run(
        `UPDATE users
         SET active_session_id = ?, last_seen = UTC_TIMESTAMP()
         WHERE id = ?`,
        [req.sessionID, user.id]
      );
    }

    return res.json({
      role: user.role,
      redirect: mustChange
        ? CHANGE_PAGE
        : HOME[user.role]
    });

  } catch (error) {
    return serverError(res, error);
  }
};

// CHANGE PASSWORD
exports.changePassword = async (req, res) => {
  try {
    const current = String(
      (req.body && req.body.currentPassword) || ''
    );

    const newPassword = String(
      (req.body && req.body.newPassword) || ''
    );

    const userId = req.session.user.id;

    const user = await db.get(
      'SELECT * FROM users WHERE id = ?',
      [userId]
    );

    if (!user) {
      return res.status(404).json({
        error: 'User account not found'
      });
    }

    // A stolen session must not be able to guess the current password
    // without limit: use the same lock-out as the login page.
    const keys = [{
      key: 'pw:' + user.id,
      label: user.login_id + ' (password change)',
      max: 5
    }];

    const wait = await limiter.minutesLeft(keys);

    if (wait) {
      return res.status(429).json({
        error: tooMany(wait)
      });
    }

    const currentCorrect = await bcrypt.compare(
      current,
      user.password_hash
    );

    if (!currentCorrect) {
      await limiter.recordFailure(keys);

      return res.status(400).json({
        error: 'Your current password is incorrect'
      });
    }

    await limiter.clear(keys[0].key);

    if (newPassword.length < 8) {
      return res.status(400).json({
        error: 'The new password must be at least 8 characters'
      });
    }

    if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({
        error: 'The new password must be 72 characters or fewer'
      });
    }

    if (
      WEAK_PASSWORDS.has(newPassword.toLowerCase()) ||
      newPassword.toLowerCase() === String(user.login_id).toLowerCase()
    ) {
      return res.status(400).json({
        error: 'That password is too easy to guess. Choose a different one'
      });
    }

    if (newPassword === current) {
      return res.status(400).json({
        error: 'The new password must be different from the current one'
      });
    }

    if (
      newPassword.toLowerCase() ===
      String(process.env.DEFAULT_PASSWORD || '').toLowerCase()
    ) {
      return res.status(400).json({
        error: 'Choose your own password, not the default one'
      });
    }

    const passwordHash = await bcrypt.hash(
      newPassword,
      10
    );

    await db.run(
      `UPDATE users
       SET password_hash = ?, must_change_password = 0
       WHERE id = ?`,
      [passwordHash, user.id]
    );

    req.session.user.mustChange = false;

    return res.json({
      redirect: HOME[user.role]
    });

  } catch (error) {
    return serverError(res, error);
  }
};

// LOGOUT
exports.logout = async (req, res) => {
  try {
    const user = req.session.user;

    if (user) {
      await db.run(
        `UPDATE users
         SET active_session_id = NULL
         WHERE id = ? AND active_session_id = ?`,
        [user.id, req.sessionID]
      );
    }

    req.session.destroy((err) => {
      if (err) {
        console.error('Session destruction error:', err);

        if (!res.headersSent) {
          return res.status(500).json({
            error: 'Could not complete logout'
          });
        }

        return;
      }

      res.clearCookie('connect.sid');
      return res.json({ ok: true });
    });

  } catch (error) {
    return serverError(res, error);
  }
};

// CURRENT LOGGED-IN USER
exports.me = (req, res) => {
  return res.json(req.session.user);
};
