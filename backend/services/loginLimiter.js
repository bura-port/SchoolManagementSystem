const db = require('../config/database');

const MAX_PER_ACCOUNT = 5;      // wrong passwords for one ID from one connection
const MAX_PER_CONNECTION = 20;  // wrong passwords from one connection, for any IDs
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

// The visitor's address. Behind the Cloudflare tunnel it comes from Cloudflare's own header.
exports.clientIp = (req) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return String(req.headers['cf-connecting-ip'] || forwarded || req.ip || 'unknown').slice(0, 64);
};

exports.keysFor = (loginId, ip) => [
  { key: 'acct:' + loginId.toLowerCase() + '|' + ip, label: loginId + ' (from ' + ip + ')', max: MAX_PER_ACCOUNT },
  { key: 'ip:' + ip, label: 'Any ID from ' + ip, max: MAX_PER_CONNECTION }
];

// Minutes left if any of these keys is locked, otherwise 0
exports.minutesLeft = (keys) => {
  const now = Date.now();
  let longest = 0;
  keys.forEach(k => {
    const r = db.prepare('SELECT locked_until FROM login_failures WHERE key = ?').get(k.key);
    if (r && r.locked_until && r.locked_until > now) longest = Math.max(longest, r.locked_until - now);
  });
  return longest ? Math.ceil(longest / 60000) : 0;
};

exports.recordFailure = (keys) => {
  const now = Date.now();
  const upsert = db.prepare(`
    INSERT INTO login_failures (key, label, count, window_start, locked_until)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET label = excluded.label, count = excluded.count,
      window_start = excluded.window_start, locked_until = excluded.locked_until
  `);
  keys.forEach(k => {
    const r = db.prepare('SELECT * FROM login_failures WHERE key = ?').get(k.key);
    const fresh = !r || now - r.window_start > WINDOW_MS || (r.locked_until && r.locked_until <= now);
    const count = fresh ? 1 : r.count + 1;
    const start = fresh ? now : r.window_start;
    upsert.run(k.key, k.label, count, start, count >= k.max ? now + LOCK_MS : null);
  });
  // Tidy up old records
  db.prepare('DELETE FROM login_failures WHERE window_start < ? AND (locked_until IS NULL OR locked_until < ?)')
    .run(now - 24 * 60 * 60 * 1000, now);
};

exports.clear = (key) => db.prepare('DELETE FROM login_failures WHERE key = ?').run(key);

// For the manager's Security page
exports.lockedList = () => {
  const now = Date.now();
  return db.prepare('SELECT key, label, locked_until FROM login_failures WHERE locked_until > ? ORDER BY locked_until DESC')
    .all(now)
    .map(r => ({ key: r.key, label: r.label, minutes: Math.ceil((r.locked_until - now) / 60000) }));
};
exports.unlock = (key) => db.prepare('DELETE FROM login_failures WHERE key = ?').run(key);
exports.unlockAll = () => db.prepare('DELETE FROM login_failures').run();