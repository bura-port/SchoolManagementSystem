const db = require('../config/database');
const {
  KINDS,
  MAX_FILES_PER_KIND,
  requiredKinds,
  slotsFor,
  detectType,
  safeName
} = require('../services/studentDocsService');

const FILE_COLUMNS =
  'id, kind, original_name, mime, size, uploaded_at';

// The class and academic year the student is registering for:
// a pending request for the current year counts, otherwise the
// student's present class and year.
async function registration(studentId) {
  const me = await db.get(
    `SELECT s.class_id, s.year_id, c.name AS class_name, y.name AS year_name
     FROM students s
     JOIN classes c ON c.id = s.class_id
     LEFT JOIN academic_years y ON y.id = s.year_id
     WHERE s.user_id = ?`,
    [studentId]
  );
  if (!me) return null;

  const current = await db.get(
    'SELECT id FROM academic_years WHERE is_current = 1 LIMIT 1'
  );

  if (current) {
    const pending = await db.get(
      `SELECT r.to_class_id, r.academic_year_id,
              c.name AS class_name, y.name AS year_name
       FROM promotion_requests r
       JOIN classes c ON c.id = r.to_class_id
       JOIN academic_years y ON y.id = r.academic_year_id
       WHERE r.student_id = ?
         AND r.academic_year_id = ?
         AND r.status = 'pending'`,
      [studentId, current.id]
    );

    if (pending) {
      return {
        class_id: pending.to_class_id,
        class_name: pending.class_name,
        year_id: pending.academic_year_id,
        year_name: pending.year_name,
        pending: true
      };
    }
  }

  return {
    class_id: me.class_id,
    class_name: me.class_name,
    year_id: me.year_id,
    year_name: me.year_name,
    pending: false
  };
}

function sendFile(res, file, download) {
  res.set('Content-Type', file.mime);
  res.set(
    'Content-Disposition',
    (download ? 'attachment' : 'inline') +
    '; filename="' + safeName(file.original_name) + '"'
  );
  res.set('Cache-Control', 'private, no-store');
  // The browser's PDF viewer needs a relaxed policy; the file was
  // checked to be a real PDF when it was uploaded.
  if (file.mime === 'application/pdf') {
    res.removeHeader('Content-Security-Policy');
  }
  return res.send(file.data);
}

// =====================================================================
// STUDENT SIDE
// =====================================================================

// The upload places (slots) for the student's grade and what is uploaded.
exports.studentList = async (req, res, next) => {
  try {
    const studentId = req.session.user.id;
    const reg = await registration(studentId);

    if (!reg) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const slots = slotsFor(reg.class_name);

    if (slots.length) {
      const files = await db.all(
        `SELECT ${FILE_COLUMNS}
         FROM student_documents
         WHERE student_id = ?
         ORDER BY id`,
        [studentId]
      );

      slots.forEach(slot => {
        slot.files = files.filter(f => f.kind === slot.kind);
      });
    }

    res.set('Cache-Control', 'no-store');
    res.json({
      class_name: reg.class_name,
      year_name: reg.year_name,
      pending: reg.pending,
      max_files: MAX_FILES_PER_KIND,
      slots
    });
  } catch (err) {
    next(err);
  }
};

// Upload (or replace) the file(s) of one document place.
exports.studentUpload = async (req, res, next) => {
  try {
    const studentId = req.session.user.id;
    const kind = String(req.params.kind || '');
    const reg = await registration(studentId);

    if (!reg) {
      return res.status(404).json({ error: 'Student not found' });
    }

    if (!requiredKinds(reg.class_name).includes(kind)) {
      return res.status(400).json({
        error: 'This document is not needed for ' + reg.class_name + '.'
      });
    }

    const files = req.files || [];

    if (!files.length) {
      return res.status(400).json({ error: 'Choose a file to upload.' });
    }

    if (!KINDS[kind].multi && files.length > 1) {
      return res.status(400).json({
        error: 'Upload only one file for the ' + KINDS[kind].label + '.'
      });
    }

    const checked = [];
    for (const file of files) {
      const mime = detectType(file.buffer);
      if (!mime) {
        return res.status(400).json({
          error: KINDS[kind].label +
            ': only photos (JPG, PNG, WebP) or PDF files are accepted.'
        });
      }
      checked.push({ file, mime });
    }

    // The new files replace the old ones of this place, all or nothing.
    await db.transaction(async (tx) => {
      await tx.run(
        'DELETE FROM student_documents WHERE student_id = ? AND kind = ?',
        [studentId, kind]
      );

      for (const { file, mime } of checked) {
        await tx.run(
          `INSERT INTO student_documents
             (student_id, academic_year_id, class_id, kind,
              original_name, mime, size, data)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            studentId,
            reg.year_id,
            reg.class_id,
            kind,
            safeName(file.originalname),
            mime,
            file.size,
            file.buffer
          ]
        );
      }
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
};

// A student can only open their own files.
exports.studentFile = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid file ID.' });
    }

    const file = await db.get(
      `SELECT original_name, mime, data
       FROM student_documents
       WHERE id = ? AND student_id = ?`,
      [id, req.session.user.id]
    );

    if (!file) return res.status(404).json({ error: 'File not found' });

    return sendFile(res, file, req.query.download);
  } catch (err) {
    next(err);
  }
};

// =====================================================================
// MANAGEMENT SIDE
// =====================================================================

// Every student registration (academic year + class) with its documents.
// The page groups the result by academic year and class.
exports.managementList = async (req, res, next) => {
  try {
    const enrolled = await db.all(
      `SELECT e.student_id, e.academic_year_id AS year_id, y.name AS year_name,
              e.class_id, c.name AS class_name, s.full_name, u.login_id
       FROM enrollments e
       JOIN students s ON s.user_id = e.student_id
       JOIN users u ON u.id = e.student_id
       JOIN academic_years y ON y.id = e.academic_year_id
       JOIN classes c ON c.id = e.class_id`
    );

    const docs = await db.all(
      `SELECT d.id, d.student_id, d.academic_year_id AS year_id, d.class_id,
              d.kind, d.original_name, d.mime, d.size, d.uploaded_at,
              s.full_name, u.login_id,
              y.name AS year_name, c.name AS class_name
       FROM student_documents d
       JOIN students s ON s.user_id = d.student_id
       JOIN users u ON u.id = d.student_id
       LEFT JOIN academic_years y ON y.id = d.academic_year_id
       LEFT JOIN classes c ON c.id = d.class_id
       ORDER BY d.id`
    );

    const entries = new Map();
    const keyOf = (studentId, yearId) => studentId + '|' + (yearId || 0);

    enrolled.forEach(e => {
      entries.set(keyOf(e.student_id, e.year_id), {
        student_id: e.student_id,
        login_id: e.login_id,
        full_name: e.full_name,
        year_id: e.year_id,
        year_name: e.year_name,
        class_id: e.class_id,
        class_name: e.class_name,
        files: []
      });
    });

    docs.forEach(d => {
      const key = keyOf(d.student_id, d.year_id);
      if (!entries.has(key)) {
        entries.set(key, {
          student_id: d.student_id,
          login_id: d.login_id,
          full_name: d.full_name,
          year_id: d.year_id,
          year_name: d.year_name || 'No academic year',
          class_id: d.class_id,
          class_name: d.class_name || 'No class',
          files: []
        });
      }
      entries.get(key).files.push({
        id: d.id,
        kind: d.kind,
        label: (KINDS[d.kind] && KINDS[d.kind].label) || d.kind,
        original_name: d.original_name,
        mime: d.mime,
        size: d.size,
        uploaded_at: d.uploaded_at
      });
    });

    const list = [...entries.values()].map(entry => {
      const needed = requiredKinds(entry.class_name);
      const have = new Set(entry.files.map(f => f.kind));
      return {
        ...entry,
        required_count: needed.length,
        uploaded_count: needed.filter(k => have.has(k)).length
      };
    });

    res.set('Cache-Control', 'no-store');
    res.json(list);
  } catch (err) {
    next(err);
  }
};

// View or download one stored document.
exports.managementFile = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid file ID.' });
    }

    const file = await db.get(
      `SELECT original_name, mime, data
       FROM student_documents
       WHERE id = ?`,
      [id]
    );

    if (!file) return res.status(404).json({ error: 'File not found' });

    return sendFile(res, file, req.query.download);
  } catch (err) {
    next(err);
  }
};

// Everything needed to print the file of one student.
exports.managementStudent = async (req, res, next) => {
  try {
    const studentId = Number(req.params.studentId);
    if (!Number.isSafeInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const student = await db.get(
      `SELECT s.full_name, u.login_id, c.name AS class_name, y.name AS year_name
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN classes c ON c.id = s.class_id
       LEFT JOIN academic_years y ON y.id = s.year_id
       WHERE s.user_id = ?`,
      [studentId]
    );

    if (!student) return res.status(404).json({ error: 'Student not found' });

    const history = await db.all(
      `SELECT y.name AS year_name, c.name AS class_name
       FROM enrollments e
       JOIN academic_years y ON y.id = e.academic_year_id
       JOIN classes c ON c.id = e.class_id
       WHERE e.student_id = ?
       ORDER BY y.id`,
      [studentId]
    );

    const files = await db.all(
      `SELECT d.id, d.kind, d.original_name, d.mime, d.size, d.uploaded_at,
              y.name AS year_name, c.name AS class_name
       FROM student_documents d
       LEFT JOIN academic_years y ON y.id = d.academic_year_id
       LEFT JOIN classes c ON c.id = d.class_id
       WHERE d.student_id = ?
       ORDER BY d.id`,
      [studentId]
    );

    files.forEach(f => {
      f.label = (KINDS[f.kind] && KINDS[f.kind].label) || f.kind;
    });

    res.set('Cache-Control', 'no-store');
    res.json({ student, history, files });
  } catch (err) {
    next(err);
  }
};
