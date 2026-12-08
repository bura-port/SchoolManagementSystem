const limiter = require('../services/loginLimiter');

// List the accounts / IP addresses that are locked out right now.
exports.list = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await limiter.lockedList());
  } catch (err) {
    next(err);
  }
};

// Unlock one account/IP, or everyone with key "*".
exports.unlock = async (req, res, next) => {
  try {
    const key = String((req.body && req.body.key) || '');

    if (!key || key.length > 255) {
      return res.status(400).json({ error: 'Choose who to unlock.' });
    }

    if (key === '*') {
      await limiter.unlockAll();
    } else {
      await limiter.unlock(key);
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};
