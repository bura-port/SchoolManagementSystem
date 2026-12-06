const limiter = require('../services/loginLimiter');

exports.list = (req, res) => res.json(limiter.lockedList());

exports.unlock = (req, res) => {
  const key = String((req.body && req.body.key) || '');
  if (key === '*') limiter.unlockAll();
  else limiter.unlock(key);
  res.json({ ok: true });
};