
const db = require('../config/database');
const { COMPONENTS } = require('./markService');

function round(n) {
  return Math.round(n * 100) / 100;
}

// The subjects taught in the class (from teacher assignments)
async function expectedSubjects(classId) {
  return await db.all(`
    SELECT DISTINCT s.id, s.name
    FROM assignments a
    JOIN subjects s ON s.id = a.subject_id
    WHERE a.class_id = ?
    ORDER BY s.name
  `, [classId]);
}

// Get active students enrolled in the class and academic year
async function classStudents(classId, yearId) {
  return await db.all(`
    SELECT
      st.user_id AS student_id,
      st.full_name,
      u.login_id
    FROM enrollments e
    JOIN students st ON st.user_id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE e.class_id = ?
      AND e.academic_year_id = ?
      AND u.is_active = 1
    ORDER BY st.full_name
  `, [classId, yearId]);
}

// Highest value first.
// Equal values share a rank (1, 2, 2, 4).
function giveRanks(list, key) {
  list.sort(
    (a, b) =>
      b[key] - a[key] ||
      a.full_name.localeCompare(b.full_name)
  );

  let rank = 0;
  let previous = null;

  list.forEach((item, i) => {
    if (previous === null || item[key] !== previous) {
      rank = i + 1;
    }

    item.rank = rank;
    previous = item[key];
  });

  return list;
}

// Ranking of a class for one semester.
// A student is ranked only when all components of every
// expected subject have been approved.
exports.semesterRanking = async (classId, semesterId) => {
  // Get semester
  const sem = await db.get(
    `SELECT id, name, academic_year_id
     FROM semesters
     WHERE id = ?`,
    [semesterId]
  );

  if (!sem) {
    return null;
  }

  // Get expected subjects and enrolled students
  const subjects = await expectedSubjects(classId);

  const students = await classStudents(
    classId,
    sem.academic_year_id
  );

  // Get approved marks
  const approved = await db.all(
    `SELECT
       student_id,
       subject_id,
       component,
       score
     FROM marks
     WHERE semester_id = ?
       AND status = 'approved'`,
    [semesterId]
  );

  // Organize marks by student and subject
  const parts = new Map();

  approved.forEach(m => {
    const key = m.student_id + '|' + m.subject_id;

    if (!parts.has(key)) {
      parts.set(key, {});
    }

    parts.get(key)[m.component] = m.score;
  });

  const ranked = [];
  const waiting = [];

  students.forEach(s => {
    const totals = {};
    let done = 0;
    let sum = 0;

    subjects.forEach(sub => {
      const p = parts.get(
        s.student_id + '|' + sub.id
      ) || {};

      if (COMPONENTS.every(c => p[c] !== undefined)) {
        totals[sub.id] = round(
          COMPONENTS.reduce(
            (t, c) => t + Number(p[c]),
            0
          )
        );

        sum += totals[sub.id];
        done++;
      } else {
        totals[sub.id] = null;
      }
    });

    if (subjects.length > 0 && done === subjects.length) {
      ranked.push({
        ...s,
        totals,
        total: round(sum),
        average: round(sum / subjects.length)
      });
    } else {
      waiting.push({
        ...s,
        done,
        expected: subjects.length
      });
    }
  });

  giveRanks(ranked, 'total');

  return {
    semester: sem,
    subjects,
    ranked,
    waiting
  };
};

// Ranking for the whole academic year.
// Requires every semester to be complete for each student.
exports.yearRanking = async (classId, yearId) => {
  const semesters = await db.all(
    `SELECT id, name
     FROM semesters
     WHERE academic_year_id = ?
     ORDER BY name`,
    [yearId]
  );

  if (semesters.length < 2) {
    return {
      available: false,
      semesters,
      ranked: [],
      reason: 'This academic year needs two semesters.'
    };
  }

  // Calculate each semester's ranking
  const per = [];

  for (const semester of semesters) {
    const result = await exports.semesterRanking(
      classId,
      semester.id
    );

    per.push(result);
  }

  const ranked = [];

  // Only students with complete results in every semester qualify
  if (per.length > 0 && per[0]) {
    per[0].ranked.forEach(r => {
      const rows = per.map(p =>
        p ? p.ranked.find(
          x => x.student_id === r.student_id
        ) : null
      );

      if (rows.every(Boolean)) {
        const semAverages = rows.map(x => x.average);

        ranked.push({
          student_id: r.student_id,
          full_name: r.full_name,
          login_id: r.login_id,
          semAverages,
          average: round(
            semAverages.reduce((a, b) => a + b, 0) /
            semAverages.length
          )
        });
      }
    });
  }

  giveRanks(ranked, 'average');

  return {
    available: ranked.length > 0,
    semesters,
    ranked,
    reason: ranked.length
      ? ''
      : 'It appears when the marks of both semesters are approved for the class.'
  };
};
