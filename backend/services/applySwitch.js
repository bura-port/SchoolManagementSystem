// Remembers whether new applicant registration is open or closed.
const db = require('../config/database');

async function ensureTable() {
  await db.run(
    'CREATE TABLE IF NOT EXISTS app_settings (name VARCHAR(50) PRIMARY KEY, value VARCHAR(100) NOT NULL)'
  );
}

async function isOpen() {
  await ensureTable();
  const row = await db.get("SELECT value FROM app_settings WHERE name = 'applications_open'");
  return !row || row.value === '1'; // open until management closes it
}

async function setOpen(open) {
  await ensureTable();
  await db.run(
    "REPLACE INTO app_settings (name, value) VALUES ('applications_open', ?)",
    [open ? '1' : '0']
  );
}

module.exports = { isOpen, setOpen };
