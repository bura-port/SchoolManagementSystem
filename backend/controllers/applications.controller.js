const db = require('../config/database');

const KINDS = {
  grade8_certificate: 'Grade 8 certificate',
  grade6_certificate: 'Grade 6 certificate',
  transcript: 'Grade 7 and 8 transcript'
};

// Checks what the file really is (not just its name): JPG, PNG, WebP or PDF
function detectType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png' };
  }
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return { mime: 'application/pdf' };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { mime: 'image/webp' };
  }
  return null;
}

const text = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

function phoneOf(v) {
  const p = String(v || '').replace(/[\s\-()]/g, '');
  return /^\+?\d{9,15}$/.test(p) ? p : null;
}

function safeName(name) {
  return String(name || 'file').replace(/^.*[\\/]/, '').replace(/[^\w.\- ]+/g, '_').slice(0, 80) || 'file';
}

const reference = (id) => 'APP-' + String(id).padStart(5, '0');

// ---------- Public: the application form ----------
exports.submit = (req, res) => {
  const b = req.body || {};
  if (b.website) return res.json({ reference: 'APP-00000' }); // hidden field: only bots fill it

  const fullName = text(b.fullName, 100);
  const school = text(b.school, 100);
  const zone = text(b.zone, 60);
  const woreda = text(b.woreda, 60);
  const kebele = text(b.kebele, 60);
  const phone = phoneOf(b.phone);
  const phone2 = b.phone2 ? phoneOf(b.phone2) : null;

  if (fullName.length < 3) return res.status(400).json({ error: 'Enter your full name.' });
  if (school.length < 2) return res.status(400).json({ error: 'Enter your elementary school.' });
  if (zone.length < 2) return res.status(400).json({ error: 'Enter your zone.' });
  if (woreda.length < 2) return res.status(400).json({ error: 'Enter your woreda.' });
  if (kebele.length < 2) return res.status(400).json({ error: 'Enter your kebele.' });
  if (!phone) return res.status(400).json({ error: 'Enter a valid phone number (digits only, 9 to 15 digits).' });
  if (b.phone2 && !phone2) return res.status(400).json({ error: 'The optional phone number is not valid.' });

  const f = req.files || {};
  const cert8 = f.cert8 && f.cert8[0];
  const cert6 = f.cert6 && f.cert6[0];
  const transcript = f.transcript || [];
  if (!cert8) return res.status(400).json({ error: 'Upload your Grade 8 certificate.' });
  if (!cert6) return res.status(400).json({ error: 'Upload your Grade 6 certificate.' });
  if (!transcript.length) return res.status(400).json({ error: 'Upload your Grade 7 and 8 transcript.' });

  const entries = [];
  const todo = [['grade8_certificate', cert8], ['grade6_certificate', cert6]]
    .concat(transcript.map(t => ['transcript', t]));
  for (const [kind, file] of todo) {
    const type = detectType(file.buffer);
    if (!type) {
      return res.status(400).json({ error: KINDS[kind] + ': only photos (JPG, PNG, WebP) or PDF files are accepted.' });
    }
    entries.push({ kind, file, type });
  }

  const save = db.transaction(() => {
    const r = db.prepare(`
      INSERT INTO applications (full_name, elementary_school, zone, woreda, kebele, phone, phone2)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(fullName, school, zone, woreda, kebele, phone, phone2);
    const id = r.lastInsertRowid;
    const insert = db.prepare(`
      INSERT INTO application_files (application_id, kind, original_name, mime, size, data)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    entries.forEach(e => insert.run(id, e.kind, safeName(e.file.originalname), e.type.mime, e.file.size, e.file.buffer));
    return id;
  });

  res.status(201).json({ reference: reference(save()) });
};

// ---------- Management ----------
exports.list = (req, res) => {
  const apps = db.prepare('SELECT * FROM applications ORDER BY created_at DESC, id DESC').all();
  const files = db.prepare(
    'SELECT id, application_id, kind, original_name, mime, size FROM application_files ORDER BY id'
  ).all();

  const byApp = new Map();
  files.forEach(file => {
    if (!byApp.has(file.application_id)) byApp.set(file.application_id, []);
    byApp.get(file.application_id).push(file);
  });
  res.json(apps.map(a => ({ ...a, reference: reference(a.id), files: byApp.get(a.id) || [] })));
};

exports.file = (req, res) => {
  const f = db.prepare(
    'SELECT original_name, mime, data FROM application_files WHERE id = ? AND application_id = ?'
  ).get(Number(req.params.fileId), Number(req.params.id));
  if (!f) return res.status(404).json({ error: 'File not found' });

  res.set('Content-Type', f.mime);
  res.set('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + f.original_name + '"');
  res.set('Cache-Control', 'private, no-store');
  // The browser's PDF viewer needs a relaxed policy. The file was checked to be a real PDF.
  if (f.mime === 'application/pdf') res.removeHeader('Content-Security-Policy');
  res.send(f.data);
};

const removeApplication = db.transaction((id) => {
  db.prepare('DELETE FROM application_files WHERE application_id = ?').run(id);
  return db.prepare('DELETE FROM applications WHERE id = ?').run(id).changes > 0;
});

exports.remove = (req, res) => {
  if (!removeApplication(Number(req.params.id))) {
    return res.status(404).json({ error: 'Application not found' });
  }
  res.json({ ok: true });
};