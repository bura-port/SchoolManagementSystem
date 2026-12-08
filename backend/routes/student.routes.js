
const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const c = require('../controllers/student.controller');

// All student routes require student authentication.
router.use(requireRole('student'));

// Student information.
router.get('/me', c.me);

// Academic results.
router.get('/result-years', c.resultYears);
router.get('/results', c.results);

// Next-class registration.
router.get('/next-class', c.nextClass);
router.post('/next-class', c.requestNextClass);

module.exports = router;
