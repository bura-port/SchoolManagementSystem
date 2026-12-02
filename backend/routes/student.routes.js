const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const c = require('../controllers/student.controller');

router.use(requireRole('student'));

router.get('/me', c.me);
router.get('/results', c.results);
router.get('/next-class', c.nextClass);
router.post('/next-class', c.requestNextClass);

module.exports = router;