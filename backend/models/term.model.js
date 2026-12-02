const db = require('../config/database');

exports.years = () => db.prepare('SELECT * FROM academic_years ORDER BY name DESC').all();

exports.semesters = () => db.prepare(`
  SELECT s.id, s.name, s.is_current, s.academic_year_id, y.name AS year_name
  FROM semesters s
  JOIN academic_years y ON y.id = s.academic_year_id
  ORDER BY y.name DESC, s.name
`).all();

exports.createYear = (name) =>
  db.prepare('INSERT INTO academic_years (name) VALUES (?)').run(name);

exports.createSemester = (yearId, name) =>
  db.prepare('INSERT INTO semesters (academic_year_id, name) VALUES (?, ?)').run(yearId, name);

// Only one semester (and its year) can be current at a time.
// Students without an academic year are placed in the first year that is started.
exports.setCurrent = db.transaction((semesterId) => {
  const sem = db.prepare('SELECT academic_year_id FROM semesters WHERE id = ?').get(semesterId);
  if (!sem) return false;
  const hadCurrentYear = db.prepare('SELECT 1 FROM academic_years WHERE is_current = 1').get();

  db.prepare('UPDATE semesters SET is_current = 0').run();
  db.prepare('UPDATE academic_years SET is_current = 0').run();
  db.prepare('UPDATE semesters SET is_current = 1 WHERE id = ?').run(semesterId);
  db.prepare('UPDATE academic_years SET is_current = 1 WHERE id = ?').run(sem.academic_year_id);

  if (!hadCurrentYear) {
    db.prepare('UPDATE students SET year_id = ? WHERE year_id IS NULL').run(sem.academic_year_id);
    db.prepare(`
      INSERT OR IGNORE INTO enrollments (student_id, academic_year_id, class_id)
      SELECT user_id, year_id, class_id FROM students WHERE year_id = ?
    `).run(sem.academic_year_id);
  }
  return true;
});

exports.removeSemester = (id) => db.prepare('DELETE FROM semesters WHERE id = ?').run(id);
exports.removeYear = (id) => db.prepare('DELETE FROM academic_years WHERE id = ?').run(id);