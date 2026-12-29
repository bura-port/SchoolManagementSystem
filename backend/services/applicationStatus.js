// Status of each application: pending, accepted, registered or rejected.
const db = require('../config/database');

const STATUSES = ['pending', 'accepted', 'registered', 'rejected'];

// Adds the status column the first time it is needed
async function ensureColumn() {
  const found = await db.all("SHOW COLUMNS FROM applications LIKE 'status'");
  if (!found.length) {
    await db.run("ALTER TABLE applications ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'pending'");
  }
}

async function setStatus(id, status) {
  await ensureColumn();
  const row = await db.get('SELECT id FROM applications WHERE id = ?', [id]);
  if (!row) return false;
  await db.run('UPDATE applications SET status = ? WHERE id = ?', [status, id]);
  return true;
}

// The phone number must match too, because reference numbers are easy to guess
async function track(reference, phone) {
  const match = /^\s*APP-?0*(\d{1,9})\s*$/i.exec(String(reference || ''));
  const last9 = String(phone || '').replace(/\D/g, '').slice(-9);
  if (!match || last9.length < 9) return null;

  await ensureColumn();
  const row = await db.get(
    'SELECT full_name, phone, phone2, status FROM applications WHERE id = ?',
    [Number(match[1])]
  );
  if (!row) return null;

  const same = p => String(p || '').replace(/\D/g, '').slice(-9) === last9;
  if (!same(row.phone) && !same(row.phone2)) return null;
  return { fullName: row.full_name, status: row.status };
}

module.exports = { STATUSES, setStatus, track };
