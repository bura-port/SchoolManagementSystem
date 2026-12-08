const fs = require('fs');
const path = require('path');
const db = require('../backend/config/database');

(async () => {
  try {
    await db.ping();
    const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.mysql.sql'), 'utf8');
    const statements = sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean);
    for (const statement of statements) await db.exec(statement);
    const tables = await db.all('SHOW TABLES');
    console.log('MySQL is ready. ' + tables.length + ' tables exist.');
  } catch (err) {
    console.error('Setup failed:', err.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
})();