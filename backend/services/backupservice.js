const fs = require('fs');
const path = require('path');
const mysql = require('mysql2');
const db = require('../config/database');

const folder = path.resolve(__dirname, '..', '..', 'database', 'backups');

// New backups are .sql files. Old SQLite .db files stay listed/downloadable.
const NAME = /^school-[A-Za-z0-9-]+\.(sql|db)$/;
const KEEP_AUTO = 14;
const DAY = 24 * 60 * 60 * 1000;
const BATCH = 500;

function stamp() {
  return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
}

function list() {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder)
    .filter(f => NAME.test(f))
    .map(f => {
      const s = fs.statSync(path.join(folder, f));
      return {
        name: f,
        size: s.size,
        time: s.mtimeMs,
        kind: f.startsWith('school-auto-') ? 'automatic' : 'manual'
      };
    })
    .sort((a, b) => b.time - a.time);
}

// Writes a complete SQL dump of the MySQL database.
// Restore with:  mysql -u USER -p DBNAME < database/backups/FILE.sql
async function dump(file) {
  const out = fs.createWriteStream(file);
  const write = (text) =>
    out.write(text) ? Promise.resolve() : new Promise(r => out.once('drain', r));

  try {
    await write('-- School Management System backup ' + new Date().toISOString() + '\n');
    await write('SET FOREIGN_KEY_CHECKS = 0;\nSET NAMES utf8mb4;\n\n');

    const tables = await db.all(
      "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'"
    );

    for (const row of tables) {
      const table = Object.values(row)[0];
      const id = mysql.escapeId(table);

      const create = await db.get('SHOW CREATE TABLE ' + id);
      await write('DROP TABLE IF EXISTS ' + id + ';\n');
      await write(create['Create Table'] + ';\n\n');

      for (let offset = 0; ; offset += BATCH) {
        const rows = await db.all(
          'SELECT * FROM ' + id + ' ORDER BY 1 LIMIT ? OFFSET ?',
          [BATCH, offset]
        );
        if (!rows.length) break;

        const cols = Object.keys(rows[0]).map(c => mysql.escapeId(c)).join(', ');
        const values = rows
          .map(r => '(' + Object.values(r).map(v => mysql.escape(v)).join(', ') + ')')
          .join(',\n');

        await write('INSERT INTO ' + id + ' (' + cols + ') VALUES\n' + values + ';\n');
        if (rows.length < BATCH) break;
      }
      await write('\n');
    }

    await write('SET FOREIGN_KEY_CHECKS = 1;\n');
  } finally {
    await new Promise(resolve => out.end(resolve));
  }
}

async function create(prefix) {
  fs.mkdirSync(folder, { recursive: true });
  const name = 'school-' + prefix + stamp() + '.sql';
  const file = path.join(folder, name);

  try {
    await dump(file);
  } catch (err) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    throw err;
  }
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

module.exports = {
  folder,
  isValidName: (n) => NAME.test(String(n)),
  list,
  create,
  start
};
