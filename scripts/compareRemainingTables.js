require('dotenv').config();

const Database = require('better-sqlite3');
const path = require('path');
const mysql = require('../backend/config/database');

const sqlite = new Database(
    path.resolve(process.env.DB_FILE || './database/school.db'),
    { readonly: true }
);

const TABLES = [
    'academic_years',
    'announcements',
    'application_files',
    'applications',
    'assignments',
    'attendance',
    'audit_log',
    'classes',
    'semesters',
    'subjects',
    'timetable_periods',
    'timetable_slots'
];

function normalize(row) {
    const result = {};

    for (const key of Object.keys(row).sort()) {
        const value = row[key];
        result[key] = value instanceof Date
            ? value.toISOString()
            : Buffer.isBuffer(value)
                ? value.toString('base64')
                : value;
    }

    return JSON.stringify(result);
}

async function main() {
    try {
        for (const table of TABLES) {
            const oldRows = sqlite
                .prepare(`SELECT * FROM "${table}"`)
                .all();

            const newRows = await mysql.all(
                `SELECT * FROM \`${table}\``
            );

            const oldSet = new Map();
            const newSet = new Map();

            for (const row of oldRows) {
                const key = normalize(row);
                oldSet.set(key, (oldSet.get(key) || 0) + 1);
            }

            for (const row of newRows) {
                const key = normalize(row);
                newSet.set(key, (newSet.get(key) || 0) + 1);
            }

            const missing = [];
            const additional = [];

            for (const [key, count] of oldSet) {
                const difference = count - (newSet.get(key) || 0);
                for (let i = 0; i < difference; i++) {
                    missing.push(JSON.parse(key));
                }
            }

            for (const [key, count] of newSet) {
                const difference = count - (oldSet.get(key) || 0);
                for (let i = 0; i < difference; i++) {
                    additional.push(JSON.parse(key));
                }
            }

            console.log(`\nTABLE: ${table}`);
            console.log(`SQLite: ${oldRows.length} | MySQL: ${newRows.length}`);

            if (missing.length === 0 && additional.length === 0) {
                console.log('RESULT: MATCH');
            } else {
                console.log('RESULT: DIFFERENCES FOUND');
                console.log('Records missing from MySQL:', missing.length);
                console.log('Additional records in MySQL:', additional.length);
                console.log('First missing record:', missing[0] || 'None');
                console.log('First additional record:', additional[0] || 'None');
            }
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
