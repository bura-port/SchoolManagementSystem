
const db = require('../config/database');

const MAX_PER_ACCOUNT = 5;
const MAX_PER_CONNECTION = 20;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// The visitor's address.
// X-Forwarded-For and CF-Connecting-IP can be typed by anybody, so they must
// NOT be trusted blindly: that would let an attacker pretend to be a new IP
// on every attempt and never get locked out. req.ip is already worked out by
// Express from the real proxy chain (see "trust proxy" in server.js).
// Only if you really run behind Cloudflare and nothing else can reach this
// server, set TRUST_CF_CONNECTING_IP=true to use Cloudflare's header.
exports.clientIp = (req) => {
  const cf = req.headers['cf-connecting-ip'];

  const ip =
    process.env.TRUST_CF_CONNECTING_IP === 'true' && cf
      ? cf
      : req.ip;

  return String(ip || 'unknown').slice(0, 64);
};

exports.keysFor = (loginId, ip) => [
  {
    key: 'acct:' + loginId.toLowerCase() + '|' + ip,
    label: loginId + ' (from ' + ip + ')',
    max: MAX_PER_ACCOUNT
  },
  {
    key: 'ip:' + ip,
    label: 'Any ID from ' + ip,
    max: MAX_PER_CONNECTION
  }
];

// Check whether an account or IP is locked.
exports.minutesLeft = async (keys) => {
  const now = Date.now();
  let longest = 0;

  for (const item of keys) {
    const row = await db.get(
      'SELECT locked_until FROM login_failures WHERE fail_key = ?',
      [item.key]
    );

    if (row && row.locked_until) {
      const lockedUntil = Number(row.locked_until);

      if (lockedUntil > now) {
        longest = Math.max(
          longest,
          lockedUntil - now
        );
      }
    }
  }

  return longest ? Math.ceil(longest / 60000) : 0;
};

// Record failed login attempts.
exports.recordFailure = async (keys) => {
  const now = Date.now();

  await db.transaction(async (tx) => {
    for (const item of keys) {

      // Create the record if it does not exist.
      await tx.run(
        `INSERT IGNORE INTO login_failures
          (fail_key, label, fails, window_start, locked_until)
         VALUES (?, ?, 0, ?, NULL)`,
        [item.key, item.label, now]
      );

      // Lock and read the record.
      const row = await tx.get(
        `SELECT *
         FROM login_failures
         WHERE fail_key = ?
         FOR UPDATE`,
        [item.key]
      );

      const windowStart = Number(row.window_start);

      const lockedUntil =
        row.locked_until === null
          ? null
          : Number(row.locked_until);

      const fresh =
        now - windowStart > WINDOW_MS ||
        (lockedUntil !== null && lockedUntil <= now);

      const count = fresh
        ? 1
        : Number(row.fails) + 1;

      const start = fresh ? now : windowStart;

      const lockUntil =
        count >= item.max
          ? now + LOCK_MS
          : null;

      await tx.run(
        `UPDATE login_failures
         SET label = ?,
             fails = ?,
             window_start = ?,
             locked_until = ?
         WHERE fail_key = ?`,
        [
          item.label,
          count,
          start,
          lockUntil,
          item.key
        ]
      );
    }

    // Clean up old records.
    await tx.run(
      `DELETE FROM login_failures
       WHERE window_start < ?
       AND (locked_until IS NULL OR locked_until < ?)`,
      [now - DAY_MS, now]
    );
  });
};

// Clear failed attempts for one key.
exports.clear = async (key) => {
  return db.run(
    'DELETE FROM login_failures WHERE fail_key = ?',
    [key]
  );
};

// Get currently locked accounts and IP addresses.
exports.lockedList = async () => {
  const now = Date.now();

  const rows = await db.all(
    `SELECT fail_key, label, locked_until
     FROM login_failures
     WHERE locked_until > ?
     ORDER BY locked_until DESC`,
    [now]
  );

  return rows.map((row) => ({
    key: row.fail_key,
    label: row.label,
    minutes: Math.ceil(
      (Number(row.locked_until) - now) / 60000
    )
  }));
};

// Unlock one account or IP.
exports.unlock = async (key) => {
  return exports.clear(key);
};

// Unlock everyone.
exports.unlockAll = async () => {
  return db.run('DELETE FROM login_failures');
};
