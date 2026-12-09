const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const c = require('../controllers/management.controller');
const people = require('../controllers/people.controller');
const promo = require('../controllers/promotion.controller');
const dash = require('../controllers/dashboard.controller');
const approval = require('../controllers/approval.controller');
const reports = require('../controllers/reports.controller');
const studentDocs = require('../controllers/studentDocs.controller');

router.use(requireRole('management'));

router.get('/stats', dash.stats);

router.get('/classes', c.classes.list);
router.post('/classes', c.classes.add);
router.delete('/classes/:id', c.classes.remove);

router.get('/subjects', c.subjects.list);
router.post('/subjects', c.subjects.add);
router.delete('/subjects/:id', c.subjects.remove);

router.get('/teachers', c.teachers.list);
router.post('/teachers', c.teachers.add);
router.patch('/teachers/:id', c.teachers.setActive);
router.delete('/teachers/:id', people.removeTeacher);

router.get('/students/all', reports.allStudents);
router.get('/students', people.listStudents);
router.post('/students', c.students.add);
router.patch('/students/:id', c.students.setActive);
router.patch('/students/:id/class', people.moveStudent);
router.delete('/students/:id', people.removeStudent);

router.patch('/users/:id/password', c.resetPassword);

router.get('/assignments', c.assignments.list);
router.post('/assignments', c.assignments.add);
router.delete('/assignments/:id', c.assignments.remove);

router.get('/terms', c.terms.list);
router.post('/terms/years', c.terms.addYear);
router.post('/terms/semesters', c.terms.addSemester);
router.patch('/terms/semesters/:id/current', c.terms.setCurrent);
router.delete('/terms/semesters/:id', c.terms.removeSemester);
router.delete('/terms/years/:id', c.terms.removeYear);

router.get('/marks', approval.list);
router.post('/marks/approve', approval.approve);
router.post('/marks/return', approval.sendBack);

router.get('/rank', reports.rank);

router.get('/promotions', promo.list);
router.get('/promotions/status', promo.status);
router.post('/promotions/approve-all', promo.approveAll);
router.post('/promotions/:id/approve', promo.approve);
router.post('/promotions/:id/reject', promo.reject);


// Stored past-year documents of students (grouped by year and class on the page)
router.get('/student-files', studentDocs.managementList);
router.get('/student-files/file/:id', studentDocs.managementFile);
router.get('/student-files/student/:studentId', studentDocs.managementStudent);

module.exports = router;