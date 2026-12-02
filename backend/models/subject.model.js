const db = require('../config/database');

exports.all = () => db.prepare('SELECT * FROM subjects ORDER BY name').all();
exports.create = (name) => db.prepare('INSERT INTO subjects (name) VALUES (?)').run(name);
exports.remove = (id) => db.prepare('DELETE FROM subjects WHERE id = ?').run(id);