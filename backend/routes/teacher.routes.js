const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const c = require('../controllers/teacher.controller');

router.use(requireRole('teacher'));

router.get('/classes', c.classes);
router.get('/sheet/:assignmentId', c.sheet);
router.post('/sheet/:assignmentId/save', c.save);
router.post('/sheet/:assignmentId/submit', c.submit);
router.get('/submissions', c.submissions);

module.exports = router;