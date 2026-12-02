const db = require('../config/database');

exports.all = () => db.prepare('SELECT * FROM classes ORDER BY name').all();
exports.create = (name) => db.prepare('INSERT INTO classes (name) VALUES (?)').run(name);
exports.remove = (id) => db.prepare('DELETE FROM classes WHERE id = ?').run(id);