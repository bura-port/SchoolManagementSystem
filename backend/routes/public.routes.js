const router = require('express').Router();
const multer = require('multer');
const applications = require('../controllers/applications.controller');
const announcements = require('../controllers/announcements.controller');
const { clientIp } = require('../services/loginLimiter');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 6, fields: 12, fieldSize: 500 }
}).fields([
  { name: 'cert8', maxCount: 1 },
  { name: 'cert6', maxCount: 1 },
  { name: 'transcript', maxCount: 4 }
]);

// At most 5 applications per hour from one connection
const hits = new Map();
function limit(req, res, next) {
  const ip = clientIp(req);
  const now = Date.now();

  // Forget addresses that have been quiet for an hour (keeps memory small).
  for (const [key, times] of hits) {
    if (!times.some(t => now - t < 60 * 60 * 1000)) hits.delete(key);
  }

  const recent = (hits.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  if (recent.length >= 5) {
    return res.status(429).json({ error: 'Too many applications from this connection. Please try again later.' });
  }
  recent.push(now);
  hits.set(ip, recent);
  next();
}
const applySwitch = require('../services/applySwitch');

router.get('/apply/status', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ open: await applySwitch.isOpen() });
  } catch (err) { next(err); }
});

// Refuse applications while registration is closed
async function whenOpen(req, res, next) {
  try {
    if (await applySwitch.isOpen()) return next();
    res.status(403).json({ error: 'Registration for new applicants is closed.' });
  } catch (err) { next(err); }
}
const applicationStatus = require('../services/applicationStatus');

// At most 20 status checks per 15 minutes from one connection
const trackHits = new Map();
router.post('/track', async (req, res, next) => {
  try {
    const now = Date.now();
    const ip = clientIp(req);
    const recent = (trackHits.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
    if (recent.length >= 20) {
      return res.status(429).json({ error: 'Too many checks. Please try again later.' });
    }
    trackHits.set(ip, [...recent, now]);

    const found = await applicationStatus.track(req.body && req.body.reference, req.body && req.body.phone);
    if (!found) {
      return res.status(404).json({ error: 'No application matches this reference and phone number.' });
    }
    res.set('Cache-Control', 'no-store');
    res.json(found);
  } catch (err) { next(err); }
});
function uploadMessage(err) {
  if (err.code === 'LIMIT_FILE_SIZE') return 'Each file must be 5 MB or smaller.';
  if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
    return 'Too many files. Upload one file for each certificate and up to 4 for the transcript.';
  }
  return 'The upload applySwitch.jscould not be read. Please try again.';
}

// Public notices for the welcome page and the application page
router.get('/announcements', announcements.publicList);

router.post('/apply', whenOpen, limit, (req, res, next) => {
  upload(req, res, (err) => {
    if (err) return res.status(400).json({ error: uploadMessage(err) });
    next();
  });
}, applications.submit);

module.exports = router;
