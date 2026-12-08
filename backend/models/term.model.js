
const db = require('../config/database');

// Get all academic years
exports.years = async () => {
  return await db.all(`
    SELECT *
    FROM academic_years
    ORDER BY name DESC
  `);
};

// Get all semesters
exports.semesters = async () => {
  return await db.all(`
    SELECT
      s.id,
      s.name,
      s.is_current,
      s.academic_year_id,
      y.name AS year_name
    FROM semesters s
    JOIN academic_years y
      ON y.id = s.academic_year_id
    ORDER BY y.name DESC, s.name
  `);
};

// Create an academic year
exports.createYear = async (name) => {
  return await db.run(
    'INSERT INTO academic_years (name) VALUES (?)',
    [name]
  );
};

// Create a semester
exports.createSemester = async (yearId, name) => {
  return await db.run(
    'INSERT INTO semesters (academic_year_id, name) VALUES (?, ?)',
    [yearId, name]
  );
};

// Set one semester and its academic year as current
exports.setCurrent = async (semesterId) => {
  return await db.transaction(async (tx) => {
    const sem = await tx.get(
      'SELECT academic_year_id FROM semesters WHERE id = ?',
      [semesterId]
    );

    if (!sem) {
      return false;
    }

    const hadCurrentYear = await tx.get(
      'SELECT 1 AS found FROM academic_years WHERE is_current = 1 LIMIT 1'
    );

    // Reset current semester and academic year
    await tx.run('UPDATE semesters SET is_current = 0');
    await tx.run('UPDATE academic_years SET is_current = 0');

    // Set the selected semester and its academic year
    await tx.run(
      'UPDATE semesters SET is_current = 1 WHERE id = ?',
      [semesterId]
    );

    await tx.run(
      'UPDATE academic_years SET is_current = 1 WHERE id = ?',
      [sem.academic_year_id]
    );

    // If this is the first academic year, assign students
    // who do not yet have an academic year.
    if (!hadCurrentYear) {
      await tx.run(
        'UPDATE students SET year_id = ? WHERE year_id IS NULL',
        [sem.academic_year_id]
      );

      // MySQL equivalent of SQLite INSERT OR IGNORE.
      // Requires a UNIQUE key preventing duplicate enrollments.
      await tx.run(`
        INSERT IGNORE INTO enrollments
          (student_id, academic_year_id, class_id)
        SELECT user_id, year_id, class_id
        FROM students
        WHERE year_id = ?
      `, [sem.academic_year_id]);
    }

    return true;
  });
};

// Delete a semester
exports.removeSemester = async (id) => {
  return await db.run(
    'DELETE FROM semesters WHERE id = ?',
    [id]
  );
};

// Delete an academic year
exports.removeYear = async (id) => {
  return await db.run(
    'DELETE FROM academic_years WHERE id = ?',
    [id]
  );
};
