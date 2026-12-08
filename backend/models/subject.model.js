
const db = require('../config/database');

// Get all subjects.
exports.all = async () => {
  return await db.all(
    'SELECT * FROM subjects ORDER BY name'
  );
};

// Create a subject.
exports.create = async (name) => {
  return await db.run(
    'INSERT INTO subjects (name) VALUES (?)',
    [name]
  );
};

// Delete a subject.
exports.remove = async (id) => {
  return await db.run(
    'DELETE FROM subjects WHERE id = ?',
    [id]
  );
};
