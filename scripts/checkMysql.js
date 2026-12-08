const db = require('../backend/config/database');

(async () => {
  try {
    const v = await db.get('SELECT VERSION() AS v, @@time_zone AS tz');
    console.log('Connected to MySQL ' + v.v);
    const tables = await db.all('SHOW TABLES');
    for (const row of tables) {
      const name = Object.values(row)[0];
      const n = await db.get('SELECT COUNT(*) AS n FROM `' + name + '`');
      console.log(' - ' + name + ': ' + n.n + ' row(s)');
    }
  } catch (err) {
    console.error('Could not connect:', err.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
})();