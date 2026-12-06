const fs = require('fs');
const path = require('path');
const db = require('../config/database');

const folder = path.resolve(__dirname, '..', '..', 'database', 'backups');
const NAME = /^school-[A-Za-z0-9-]+\.db$/;
const KEEP_AUTO = 14;
const DAY = 24 * 60 * 60 * 1000;

function stamp() {
  return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
}

function list() {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder)
    .filter(f => NAME.test(f))
    .map(f => {
      const s = fs.statSync(path.join(folder, f));
      return { name: f, size: s.size, time: s.mtimeMs, kind: f.startsWith('school-auto-') ? 'automatic' : 'manual' };
    })
    .sort((a, b) => b.time - a.time);
}

async function create(prefix) {
  fs.mkdirSync(folder, { recursive: true });
  const name = 'school-' + prefix + stamp() + '.db';
  await db.backup(path.join(folder, name));
  return name;
}

// Keeps the 14 newest automatic backups
function prune() {
  list().filter(b => b.kind === 'automatic').slice(KEEP_AUTO)
    .forEach(b => fs.unlinkSync(path.join(folder, b.name)));
}

// Makes an automatic backup when the server starts and then every 6 hours,
// if the last automatic backup is older than a day.
function start() {
  const run = async () => {
    try {
      const last = list().find(b => b.kind === 'automatic');
      if (!last || Date.now() - last.time > DAY) {
        await create('auto-');
        prune();
      }
    } catch (err) {
      console.error('Automatic backup failed:', err.message);
    }
  };
  run();
  setInterval(run, 6 * 60 * 60 * 1000);
}

module.exports = { folder, isValidName: (n) => NAME.test(String(n)), list, create, start };