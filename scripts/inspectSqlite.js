const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

const file = path.resolve(process.env.DB_FILE || './database/school.db');
const source = new Database(file, {
    readonly: true,
    fileMustExist: true
});

try {
    console.log('SQLite source:', file);
    console.log('\nSQLite tables and row counts:');

    const tables = source.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();

    for (const { name } of tables) {
        const safeName = name.replace(/"/g, '""');
        const result = source
            .prepare(`SELECT COUNT(*) AS count FROM "${safeName}"`)
            .get();

        console.log(` - ${name}: ${result.count} row(s)`);
    }
} catch (error) {
    console.error('Inspection failed:', error.message);
    process.exitCode = 1;
} finally {
    source.close();
}
