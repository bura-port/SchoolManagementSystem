require('../config/more-schema'); // adds the newer tables before anything uses them

const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const ann = require('../controllers/announcements.controller');
const apps = require('../controllers/applications.controller');
const backups = require('../controllers/backup.controller');
const att = require('../controllers/attendance.controller');
const imp = require('../controllers/import.controller');
const acad = require('../controllers/academics.controller');
const security = require('../controllers/security.controller');
const tt = require('../controllers/timetable.controller');

const manager = requireRole('management');

// Announcements
router.get('/announcements', requireRole('teacher', 'student', 'management'), ann.listForMe);
router.post('/management/announcements', manager, ann.create);
router.delete('/management/announcements/:id', manager, ann.remove);

// New applicants
router.get('/management/applications', manager, apps.list);
router.get('/management/applications/:id/files/:fileId', manager, apps.file);
router.delete('/management/applications/:id', manager, apps.remove);

// Backups
router.get('/management/backups', manager, backups.list);
router.post('/management/backups', manager, backups.create);
router.get('/management/backups/:name', manager, backups.download);

// Attendance
router.get('/teacher/attendance/:assignmentId', requireRole('teacher'), att.teacherSheet);
router.post('/teacher/attendance/:assignmentId', requireRole('teacher'), att.teacherSave);
router.get('/student/attendance', requireRole('student'), att.studentSummary);
router.get('/management/attendance', manager, att.managementSummary);

// Import students
router.post('/management/students/import', manager, imp.importStudents);

// Marks overview, report cards and export
router.get('/management/overview', manager, acad.overview);
router.get('/management/overview.csv', manager, acad.overviewCsv);

// Login security
router.get('/management/security', manager, security.list);
router.post('/management/security/unlock', manager, security.unlock);

// Timetable
router.get('/management/timetable', manager, tt.managementGet);
router.post('/management/timetable', manager, tt.managementSave);
router.get('/teacher/timetable', requireRole('teacher'), tt.teacherGet);
router.get('/student/timetable', requireRole('student'), tt.studentGet);

module.exports = router;