const fs = require('fs');
const path = require('path');

const dirs = [
  'frontend/css', 'frontend/js',
  'frontend/pages/shared', 'frontend/pages/management',
  'frontend/pages/teacher', 'frontend/pages/student',
  'backend/config', 'backend/routes', 'backend/controllers',
  'backend/middleware', 'backend/models', 'backend/services',
  'database/backups', 'scripts', 'tests'
];

const roles = ['auth', 'management', 'teacher', 'student'];
const files = [
  'frontend/index.html', 'frontend/css/style.css', 'frontend/js/api.js',
  ...roles.map(r => `frontend/js/${r}.js`),
  'frontend/pages/shared/change-password.html',
  ...['dashboard', 'students', 'teachers', 'classes-subjects', 'assignments',
      'terms', 'marks-monitor', 'reports'].map(p => `frontend/pages/management/${p}.html`),
  ...['my-classes', 'enter-marks', 'submissions'].map(p => `frontend/pages/teacher/${p}.html`),
  ...['results', 'report'].map(p => `frontend/pages/student/${p}.html`),
  'backend/server.js', 'backend/config/database.js',
  ...roles.map(r => `backend/routes/${r}.routes.js`),
  ...roles.map(r => `backend/controllers/${r}.controller.js`),
  ...['requireLogin', 'requireRole', 'errorHandler'].map(m => `backend/middleware/${m}.js`),
  ...['user', 'student', 'teacher', 'class', 'subject', 'term', 'assignment', 'mark', 'auditLog']
      .map(m => `backend/models/${m}.model.js`),
  ...['markService', 'gradeService', 'reportService'].map(s => `backend/services/${s}.js`),
  'database/schema.sql', 'database/seed.sql', 'scripts/createAdmin.js', 'README.md'
];

dirs.forEach(d => fs.mkdirSync(d, { recursive: true }));
files.forEach(f => { if (!fs.existsSync(f)) fs.writeFileSync(f, ''); });

fs.writeFileSync('.gitignore', 'node_modules/\n.env\n*.db\ndatabase/backups/\n');
fs.writeFileSync('.env.example', 'PORT=3000\nSESSION_SECRET=change-this-to-a-long-random-text\nDB_FILE=./database/school.db\n');
fs.writeFileSync('.env', 'PORT=3000\nSESSION_SECRET=replace-me-with-long-random-text\nDB_FILE=./database/school.db\n');

console.log('Structure created.');