const bcrypt = require('bcryptjs');
const db = require('../backend/config/database');

const [loginId, password] = process.argv.slice(2);

if (!loginId || !password || password.length < 8) {
  console.log('Usage: node scripts/createAdmin.js <login_id> <password>');
  console.log('The password must be at least 8 characters.');
  process.exit(1);
}

(async () => {
  try {
    const exists = await db.get(
      'SELECT id FROM users WHERE login_id = ?',
      [loginId]
    );

    if (exists) {
      console.log('That login ID already exists.');
      process.exitCode = 1;
      return;
    }

    const hash = await bcrypt.hash(password, 10);

    await db.run(
      'INSERT INTO users (login_id, password_hash, role) VALUES (?, ?, ?)',
      [loginId, hash, 'management']
    );

    console.log(`Management account "${loginId}" created.`);
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
})();
