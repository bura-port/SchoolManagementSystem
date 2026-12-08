
const db = require('../config/database');

const KINDS = {
  grade8_certificate: 'Grade 8 certificate',
  grade6_certificate: 'Grade 6 certificate',
  transcript: 'Grade 7 and 8 transcript'
};

// Checks the actual file content, not just its extension.
function detectType(buf) {
  if (!buf || buf.length < 12) return null;

  if (
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return { mime: 'image/jpeg' };
  }

  if (
    buf.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
  ) {
    return { mime: 'image/png' };
  }

  if (buf.subarray(0, 4).toString('latin1') === '%PDF') {
    return { mime: 'application/pdf' };
  }

  if (
    buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buf.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return { mime: 'image/webp' };
  }

  return null;
}

const text = (v, max) =>
  String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

function phoneOf(v) {
  const p = String(v || '').replace(/[\s\-()]/g, '');
  return /^\+?\d{9,15}$/.test(p) ? p : null;
}

function safeName(name) {
  return (
    String(name || 'file')
      .replace(/^.*[\\/]/, '')
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 80) || 'file'
  );
}

const reference = (id) =>
  'APP-' + String(id).padStart(5, '0');

// ---------- Public: application submission ----------

exports.submit = async (req, res, next) => {
  try {
    const b = req.body || {};

    // Hidden honeypot field used to discourage automated submissions.
    if (b.website) {
      return res.json({ reference: 'APP-00000' });
    }

    const fullName = text(b.fullName, 100);
    const school = text(b.school, 100);
    const zone = text(b.zone, 60);
    const woreda = text(b.woreda, 60);
    const kebele = text(b.kebele, 60);
    const phone = phoneOf(b.phone);
    const phone2 = b.phone2 ? phoneOf(b.phone2) : null;

    if (fullName.length < 3) {
      return res.status(400).json({
        error: 'Enter your full name.'
      });
    }

    if (school.length < 2) {
      return res.status(400).json({
        error: 'Enter your elementary school.'
      });
    }

    if (zone.length < 2) {
      return res.status(400).json({
        error: 'Enter your zone.'
      });
    }

    if (woreda.length < 2) {
      return res.status(400).json({
        error: 'Enter your woreda.'
      });
    }

    if (kebele.length < 2) {
      return res.status(400).json({
        error: 'Enter your kebele.'
      });
    }

    if (!phone) {
      return res.status(400).json({
        error: 'Enter a valid phone number (digits only, 9 to 15 digits).'
      });
    }

    if (b.phone2 && !phone2) {
      return res.status(400).json({
        error: 'The optional phone number is not valid.'
      });
    }

    // Uploaded files.
    const f = req.files || {};

    const cert8 = f.cert8 && f.cert8[0];
    const cert6 = f.cert6 && f.cert6[0];
    const transcript = f.transcript || [];

    if (!cert8) {
      return res.status(400).json({
        error: 'Upload your Grade 8 certificate.'
      });
    }

    if (!cert6) {
      return res.status(400).json({
        error: 'Upload your Grade 6 certificate.'
      });
    }

    if (!transcript.length) {
      return res.status(400).json({
        error: 'Upload your Grade 7 and 8 transcript.'
      });
    }

    const entries = [];

    const todo = [
      ['grade8_certificate', cert8],
      ['grade6_certificate', cert6]
    ].concat(
      transcript.map(file => ['transcript', file])
    );

    // Validate every uploaded file before saving anything.
    for (const [kind, file] of todo) {
      const type = detectType(file.buffer);

      if (!type) {
        return res.status(400).json({
          error:
            KINDS[kind] +
            ': only photos (JPG, PNG, WebP) or PDF files are accepted.'
        });
      }

      entries.push({
        kind,
        file,
        type
      });
    }

    // Save the application and all its files in one MySQL transaction.
    const applicationId = await db.transaction(async (tx) => {
      const result = await tx.run(
        `INSERT INTO applications
          (full_name, elementary_school, zone, woreda, kebele, phone, phone2)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          fullName,
          school,
          zone,
          woreda,
          kebele,
          phone,
          phone2
        ]
      );

      const id = result.insertId;

      for (const entry of entries) {
        await tx.run(
          `INSERT INTO application_files
            (application_id, kind, original_name, mime, size, data)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            id,
            entry.kind,
            safeName(entry.file.originalname),
            entry.type.mime,
            entry.file.size,
            entry.file.buffer
          ]
        );
      }

      return id;
    });

    return res.status(201).json({
      reference: reference(applicationId)
    });

  } catch (err) {
    next(err);
  }
};

// ---------- Management: list applications ----------

exports.list = async (req, res, next) => {
  try {
    const apps = await db.all(
      `SELECT *
       FROM applications
       ORDER BY created_at DESC, id DESC`
    );

    const files = await db.all(
      `SELECT id, application_id, kind, original_name, mime, size
       FROM application_files
       ORDER BY id`
    );

    const byApp = new Map();

    for (const file of files) {
      const applicationId = Number(file.application_id);

      if (!byApp.has(applicationId)) {
        byApp.set(applicationId, []);
      }

      byApp.get(applicationId).push(file);
    }

    const result = apps.map(application => ({
      ...application,
      reference: reference(application.id),
      files: byApp.get(Number(application.id)) || []
    }));

    return res.json(result);

  } catch (err) {
    next(err);
  }
};

// ---------- Management: view or download an application file ----------

exports.file = async (req, res, next) => {
  try {
    const fileId = Number(req.params.fileId);
    const applicationId = Number(req.params.id);

    if (
      !Number.isSafeInteger(fileId) ||
      fileId <= 0 ||
      !Number.isSafeInteger(applicationId) ||
      applicationId <= 0
    ) {
      return res.status(400).json({
        error: 'Invalid application or file ID.'
      });
    }

    const file = await db.get(
      `SELECT original_name, mime, data
       FROM application_files
       WHERE id = ? AND application_id = ?`,
      [fileId, applicationId]
    );

    if (!file) {
      return res.status(404).json({
        error: 'File not found'
      });
    }

    res.set('Content-Type', file.mime);

    res.set(
      'Content-Disposition',
      (req.query.download ? 'attachment' : 'inline') +
      '; filename="' + safeName(file.original_name) + '"'
    );

    res.set('Cache-Control', 'private, no-store');

    // The browser's PDF viewer needs a relaxed policy.
    // The uploaded file was checked to be a real PDF.
    if (file.mime === 'application/pdf') {
      res.removeHeader('Content-Security-Policy');
    }

    return res.send(file.data);

  } catch (err) {
    next(err);
  }
};

// ---------- Management: delete an application ----------

async function removeApplication(id) {
  return db.transaction(async (tx) => {
    // Delete related files first.
    await tx.run(
      'DELETE FROM application_files WHERE application_id = ?',
      [id]
    );

    // Then delete the application itself.
    const result = await tx.run(
      'DELETE FROM applications WHERE id = ?',
      [id]
    );

    return result.changes > 0;
  });
}

exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid application ID.'
      });
    }

    const deleted = await removeApplication(id);

    if (!deleted) {
      return res.status(404).json({
        error: 'Application not found'
      });
    }

    return res.json({
      ok: true
    });

  } catch (err) {
    next(err);
  }
};
