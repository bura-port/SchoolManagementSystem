require('dotenv').config();

const Database = require('better-sqlite3');
const path = require('path');
const mysql = require('../backend/config/database');

const sqliteFile = path.resolve(
    process.env.DB_FILE || './database/school.db'
);

const sqlite = new Database(sqliteFile, { readonly: true });

const TABLES = [
    'enrollments',
    'login_failures',
    'promotion_requests'
];

async function main() {
    try {
        for (const table of TABLES) {
            console.log('\n====================================');
            console.log('TABLE:', table);
            console.log('====================================');

            const sqliteRows = sqlite
                .prepare(`SELECT * FROM "${table}"`)
                .all();

            const mysqlRows = await mysql.all(
                `SELECT * FROM \`${table}\``
            );

            console.log('\nSQLITE RECORDS:');
            console.log(JSON.stringify(sqliteRows, null, 2));

            console.log('\nMYSQL RECORDS:');
            console.log(JSON.stringify(mysqlRows, null, 2));
        }
    } catch (error) {
        console.error('Comparison failed:', error.message);
        process.exitCode = 1;
    } finally {
        sqlite.close();
        await mysql.close();
    }
}

main();
