const db = require('../config/database');

const markModel = {
  findByStudentAndTerm(studentId, termId) {
    return db
      .prepare(`
        SELECT
          m.id,
          m.student_id,
          m.subject_id,
          s.name AS subject_name,
          s.code AS subject_code,
          m.term_id,
          t.name AS term_name,
          t.is_locked AS term_is_locked,
          m.score,
          m.updated_at
        FROM marks m
        JOIN subjects s ON s.id = m.subject_id
        JOIN terms t ON t.id = m.term_id
        WHERE m.student_id = ? AND m.term_id = ?
        ORDER BY s.name ASC
      `)
      .all(studentId, termId);
  },

  findByClassSubjectAndTerm(classId, subjectId, termId) {
    return db
      .prepare(`
        SELECT
          st.id AS student_id,
          st.student_code,
          st.full_name,
          m.id AS mark_id,
          m.score,
          m.updated_at
        FROM students st
        LEFT JOIN marks m
          ON m.student_id = st.id
         AND m.subject_id = ?
         AND m.term_id = ?
        WHERE st.class_id = ?
        ORDER BY st.full_name ASC
      `)
      .all(subjectId, termId, classId);
  },

  findAllForMonitor(termId = null) {
    if (termId) {
      return db
        .prepare(`
          SELECT
            m.id,
            m.student_id,
            st.student_code,
            st.full_name AS student_name,
            c.name AS class_name,
            m.subject_id,
            s.name AS subject_name,
            m.term_id,
            t.name AS term_name,
            m.score,
            m.updated_at
          FROM marks m
          JOIN students st ON st.id = m.student_id
          LEFT JOIN classes c ON c.id = st.class_id
          JOIN subjects s ON s.id = m.subject_id
          JOIN terms t ON t.id = m.term_id
          WHERE m.term_id = ?
          ORDER BY t.id DESC, c.name ASC, st.full_name ASC, s.name ASC
        `)
        .all(termId);
    }

    return db
      .prepare(`
        SELECT
          m.id,
          m.student_id,
          st.student_code,
          st.full_name AS student_name,
          c.name AS class_name,
          m.subject_id,
          s.name AS subject_name,
          m.term_id,
          t.name AS term_name,
          m.score,
          m.updated_at
        FROM marks m
        JOIN students st ON st.id = m.student_id
        LEFT JOIN classes c ON c.id = st.class_id
        JOIN subjects s ON s.id = m.subject_id
        JOIN terms t ON t.id = m.term_id
        ORDER BY t.id DESC, c.name ASC, st.full_name ASC, s.name ASC
      `)
      .all();
  },

  upsert({ studentId, subjectId, termId, score }) {
    const stmt = db.prepare(`
      INSERT INTO marks (student_id, subject_id, term_id, score, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, subject_id, term_id)
      DO UPDATE SET
        score = excluded.score,
        updated_at = datetime('now')
    `);
    stmt.run(studentId, subjectId, termId, score);
    return db
      .prepare(`
        SELECT id, student_id, subject_id, term_id, score, updated_at
        FROM marks
        WHERE student_id = ? AND subject_id = ? AND term_id = ?
      `)
      .get(studentId, subjectId, termId);
  },
};

module.exports = markModel;