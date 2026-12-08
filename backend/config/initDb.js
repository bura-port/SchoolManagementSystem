// Creates the base tables (from database/schema.mysql.sql) when they are
// missing, and the first management account when none exists.
// Safe to run on every start: everything uses IF NOT EXISTS / checks first.

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const db = require('./database');

function readStatements() {
  const file = path.join(__dirname, '..', '..', 'database', 'schema.mysql.sql');
  const sql = fs.readFileSync(file, 'utf8');

  // Drop "-- comment" lines, then split on ";" at the end of a line.
  const clean = sql
    .split(/\r?\n/)
    .filter(line => !line.trim().startsWith('--'))
    .join('\n');

  return clean
    .split(/;\s*(?:\r?\n|$)/)
    .map(s => s.trim())
    .filter(Boolean);
}

async function createBaseTables() {
  const statements = readStatements();

  for (const statement of statements) {
    try {
      await db.exec(statement);
    } catch (err) {
      // Views are only a convenience; every other statement must succeed.
      if (/CREATE\s+(OR\s+REPLACE\s+)?VIEW/i.test(statement)) {
        console.warn('Skipped a view:', err.message);
      } else {
        throw err;
      }
    }
  }

  console.log(`Base schema checked (${statements.length} statements).`);
}

async function createFirstAdmin() {
  const existing = await db.get(
    "SELECT id FROM users WHERE role = 'management' LIMIT 1"
  );
  if (existing) return;

  const loginId = (process.env.ADMIN_LOGIN || 'admin').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');

  if (password.length < 8) {
    console.warn(
      'No management account exists yet. Set ADMIN_PASSWORD (at least 8 ' +
      'characters) in the environment variables and redeploy to create it.'
    );
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  await db.run(
    'INSERT INTO users (login_id, password_hash, role) VALUES (?, ?, ?)',
    [loginId, hash, 'management']
  );
  console.log(`First management account "${loginId}" created.`);
}

async function initDb() {
  await createBaseTables();
  await createFirstAdmin();
}

module.exports = initDb;