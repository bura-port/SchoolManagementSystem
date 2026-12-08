require('dotenv').config();

const Database = require('better-sqlite3');
const path = require('path');
const mysql = require('../backend/config/database');

const sqlite = new Database(
    path.resolve(process.env.DB_FILE || './database/school.db'),
    { readonly: true }
);

const TABLES = [
    'users',
    'students',
    'teachers',
    'marks'
];

async function main() {
    try {
        for (const table of TABLES) {
            const oldRows = sqlite.prepare(
                `SELECT * FROM "${table}" ORDER BY 1`
            ).all();

            const newRows = await mysql.all(
                `SELECT * FROM \`${table}\` ORDER BY 1`
            );

            console.log('\n================================');
            console.log('TABLE:', table);
            console.log('================================');

            console.log('SQLite records:', oldRows.length);
            console.log('MySQL records:', newRows.length);

            console.log('\nSQLite:');
            console.log(JSON.stringify(oldRows, null, 2));

            console.log('\nMySQL:');
            console.log(JSON.stringify(newRows, null, 2));
        }
    } catch (error) {
        console.error('Comparison error:', error.message);
        process.exitCode = 1;
    } finally {
        sqlite.close();
        await mysql.close();
    }
}

main();
