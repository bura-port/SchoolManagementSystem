
const db = require('../config/database');

// Get all classes.
exports.all = async () => {
  return await db.all(
    'SELECT * FROM classes ORDER BY name'
  );
};

// Create a class.
exports.create = async (name) => {
  return await db.run(
    'INSERT INTO classes (name) VALUES (?)',
    [name]
  );
};

// Delete a class.
exports.remove = async (id) => {
  return await db.run(
    'DELETE FROM classes WHERE id = ?',
    [id]
  );
};
