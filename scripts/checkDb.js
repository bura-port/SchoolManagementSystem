const db = require('../backend/config/database');

const tables = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  .all();

console.log('Tables created:');
tables.forEach(t => console.log(' -', t.name));