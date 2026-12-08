const backups = require('../backend/services/backupService');
const db = require('../backend/config/database');

backups.create('manual-')
  .then(name => console.log('Backup saved: database/backups/' + name))
  .catch(err => {
    console.error('Backup failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
