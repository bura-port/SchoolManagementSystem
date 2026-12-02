const path = require('path');
const fs = require('fs');
const db = require('../backend/config/database');

const folder = path.resolve(__dirname, '..', 'database', 'backups');
fs.mkdirSync(folder, { recursive: true });

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const target = path.join(folder, 'school-' + stamp + '.db');

db.backup(target)
  .then(() => {
    console.log('Backup saved: ' + target + ' (' + fs.statSync(target).size + ' bytes)');
    db.close();
  })
  .catch(err => {
    console.error('Backup failed:', err.message);
    process.exit(1);
  });