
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

// ==========================================
// ANNOUNCEMENTS
// ==========================================

router.get(
  '/announcements',
  requireRole('teacher', 'student', 'management'),
  ann.listForMe
);

router.post(
  '/management/announcements',
  manager,
  ann.create
);

router.delete(
  '/management/announcements/:id',
  manager,
  ann.remove
);

// ==========================================
// NEW APPLICANTS
// ==========================================

router.get(
  '/management/applications',
  manager,
  apps.list
);

router.get(
  '/management/applications/:id/files/:fileId',
  manager,
  apps.file
);

router.delete(
  '/management/applications/:id',
  manager,
  apps.remove
);
const applySwitch = require('../services/applySwitch');

router.get('/management/apply-status', manager, async (req, res, next) => {
  try {
    res.json({ open: await applySwitch.isOpen() });
  } catch (err) { next(err); }
});

router.put('/management/apply-status', manager, async (req, res, next) => {
  try {
    const open = req.body && req.body.open === true;
    await applySwitch.setOpen(open);
    res.json({ open });
  } catch (err) { next(err); }
});
const applicationStatus = require('../services/applicationStatus');

router.put('/management/applications/:id/status', manager, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = req.body && req.body.status;
    if (!Number.isSafeInteger(id) || id <= 0 || !applicationStatus.STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid application or status.' });
    }
    if (!(await applicationStatus.setStatus(id, status))) {
      return res.status(404).json({ error: 'Application not found' });
    }
    res.json({ ok: true });
  } catch (err) { next(err); }
});
// ==========================================
// BACKUPS
// ==========================================

router.get(
  '/management/backups',
  manager,
  backups.list
);

router.post(
  '/management/backups',
  manager,
  backups.create
);

router.get(
  '/management/backups/:name',
  manager,
  backups.download
);

// ==========================================
// ATTENDANCE
// ==========================================

router.get(
  '/teacher/attendance/:assignmentId',
  requireRole('teacher'),
  att.teacherSheet
);

router.post(
  '/teacher/attendance/:assignmentId',
  requireRole('teacher'),
  att.teacherSave
);

router.get(
  '/student/attendance',
  requireRole('student'),
  att.studentSummary
);

router.get(
  '/management/attendance',
  manager,
  att.managementSummary
);

// ==========================================
// IMPORT STUDENTS
// ==========================================

router.post(
  '/management/students/import',
  manager,
  imp.importStudents
);

// ==========================================
// ACADEMIC OVERVIEW
// ==========================================

router.get(
  '/management/overview',
  manager,
  acad.overview
);

router.get(
  '/management/overview.csv',
  manager,
  acad.overviewCsv
);

// ==========================================
// LOGIN SECURITY
// ==========================================

router.get(
  '/management/security',
  manager,
  security.list
);

router.post(
  '/management/security/unlock',
  manager,
  security.unlock
);

// ==========================================
// TIMETABLE
// ==========================================

router.get(
  '/management/timetable',
  manager,
  tt.managementGet
);

router.post(
  '/management/timetable',
  manager,
  tt.managementSave
);

router.get(
  '/teacher/timetable',
  requireRole('teacher'),
  tt.teacherGet
);

router.get(
  '/student/timetable',
  requireRole('student'),
  tt.studentGet
);

module.exports = router;
