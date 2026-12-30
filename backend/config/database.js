
require('dotenv').config();

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 3),
  maxIdle: 1,
  idleTimeout: 30000,
  queueLimit: 0,

  charset: 'utf8mb4',
  dateStrings: true,
  decimalNumbers: true,
  supportBigNumbers: true,
  flags: ['+FOUND_ROWS'],

  // Local development only. Use verified TLS in production.
  allowPublicKeyRetrieval: true
});

// Set every new connection to UTC.
pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

// Shared database interface for pools and transactions.
function tools(executor) {
  return {
    // Return all matching rows.
    async all(sql, params = []) {
      const [rows] = await executor.query(sql, params);
      return rows;
    },

    // Return the first matching row.
    async get(sql, params = []) {
      const [rows] = await executor.query(sql, params);
      return rows[0];
    },

    // Insert, update or delete.
    async run(sql, params = []) {
      const [result] = await executor.query(sql, params);

      return {
        insertId: result.insertId,
        changes: result.affectedRows
      };
    },

    // Execute SQL without returning rows.
    async exec(sql) {
      await executor.query(sql);
    },

    // Direct MySQL execute compatibility.
    async execute(sql, params = []) {
      return executor.execute(sql, params);
    }
  };
}

// Transaction support.
async function transaction(fn) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const result = await fn(tools(connection));

    await connection.commit();

    return result;

  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Transaction rollback failed:', rollbackError);
    }

    throw error;

  } finally {
    connection.release();
  }
}

module.exports = {
  ...tools(pool),
  transaction,

  ping: async () => {
    await pool.query('SELECT 1');
    return true;
  },

  close: () => pool.end(),

  pool
};
