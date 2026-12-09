
const router = require('express').Router();
const requireRole = require('../middleware/requireRole');
const c = require('../controllers/student.controller');
const docs = require('../controllers/studentDocs.controller');
const multer = require('multer');
const { MAX_FILES_PER_KIND } = require('../services/studentDocsService');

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


// Past-year documents (certificates and transcripts).
const uploadDocs = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: MAX_FILES_PER_KIND, fields: 4 }
}).array('files', MAX_FILES_PER_KIND);

function uploadMessage(err) {
  if (err.code === 'LIMIT_FILE_SIZE') return 'Each file must be 5 MB or smaller.';
  if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
    return 'Too many files. You can upload up to ' + MAX_FILES_PER_KIND + ' files.';
  }
  return 'The upload could not be read. Please try again.';
}

router.get('/documents', docs.studentList);
router.get('/documents/file/:id', docs.studentFile);
router.post('/documents/:kind', (req, res, next) => {
  uploadDocs(req, res, (err) => {
    if (err) return res.status(400).json({ error: uploadMessage(err) });
    next();
  });
}, docs.studentUpload);

module.exports = router;
