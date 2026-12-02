const bcrypt = require('bcryptjs');
const db = require('../backend/config/database');

const [loginId, password] = process.argv.slice(2);

if (!loginId || !password || password.length < 8) {
  console.log('Usage: node scripts/createAdmin.js <login_id> <password>');
  console.log('The password must be at least 8 characters.');
  process.exit(1);
}

const exists = db.prepare('SELECT id FROM users WHERE login_id = ?').get(loginId);
if (exists) {
  console.log('That login ID already exists.');
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 10);
db.prepare('INSERT INTO users (login_id, password_hash, role) VALUES (?, ?, ?)')
  .run(loginId, hash, 'management');

console.log(`Management account "${loginId}" created.`);