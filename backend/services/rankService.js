const db = require('../config/database');
const { COMPONENTS } = require('./markService');

function round(n) { return Math.round(n * 100) / 100; }

// The subjects taught in the class (from the teacher assignments)
function expectedSubjects(classId) {
  return db.prepare(`
    SELECT DISTINCT s.id, s.name
    FROM assignments a JOIN subjects s ON s.id = a.subject_id
    WHERE a.class_id = ? ORDER BY s.name
  `).all(classId);
}

function classStudents(classId, yearId) {
  return db.prepare(`
    SELECT st.user_id AS student_id, st.full_name, u.login_id
    FROM enrollments e
    JOIN students st ON st.user_id = e.student_id
    JOIN users u ON u.id = st.user_id
    WHERE e.class_id = ? AND e.academic_year_id = ? AND u.is_active = 1
    ORDER BY st.full_name
  `).all(classId, yearId);
}

// Highest value first. Equal values share a rank (1, 2, 2, 4).
function giveRanks(list, key) {
  list.sort((a, b) => b[key] - a[key] || a.full_name.localeCompare(b.full_name));
  let rank = 0;
  let previous = null;
  list.forEach((item, i) => {
    if (previous === null || item[key] !== previous) rank = i + 1;
    item.rank = rank;
    previous = item[key];
  });
  return list;
}

// Ranking of a class for one semester. A student is ranked only when the
// assignment, mid-exam and final exam of EVERY subject of the class are approved.
exports.semesterRanking = (classId, semesterId) => {
  const sem = db.prepare('SELECT id, name, academic_year_id FROM semesters WHERE id = ?').get(semesterId);
  if (!sem) return null;

  const subjects = expectedSubjects(classId);
  const students = classStudents(classId, sem.academic_year_id);
  const approved = db.prepare(
    "SELECT student_id, subject_id, component, score FROM marks WHERE semester_id = ? AND status = 'approved'"
  ).all(semesterId);

  const parts = new Map();
  approved.forEach(m => {
    const key = m.student_id + '|' + m.subject_id;
    if (!parts.has(key)) parts.set(key, {});
    parts.get(key)[m.component] = m.score;
  });

  const ranked = [];
  const waiting = [];
  students.forEach(s => {
    const totals = {};
    let done = 0;
    let sum = 0;
    subjects.forEach(sub => {
      const p = parts.get(s.student_id + '|' + sub.id) || {};
      if (COMPONENTS.every(c => p[c] !== undefined)) {
        totals[sub.id] = round(COMPONENTS.reduce((t, c) => t + p[c], 0));
        sum += totals[sub.id];
        done++;
      } else {
        totals[sub.id] = null;
      }
    });
    if (subjects.length && done === subjects.length) {
      ranked.push({ ...s, totals, total: round(sum), average: round(sum / subjects.length) });
    } else {
      waiting.push({ ...s, done, expected: subjects.length });
    }
  });

  giveRanks(ranked, 'total');
  return { semester: sem, subjects, ranked, waiting };
};

// Ranking for the whole academic year: needs every semester complete for the student.
exports.yearRanking = (classId, yearId) => {
  const semesters = db.prepare('SELECT id, name FROM semesters WHERE academic_year_id = ? ORDER BY name').all(yearId);
  if (semesters.length < 2) {
    return { available: false, semesters, ranked: [], reason: 'This academic year needs two semesters.' };
  }
  const per = semesters.map(s => exports.semesterRanking(classId, s.id));

  const ranked = [];
  per[0].ranked.forEach(r => {
    const rows = per.map(p => p.ranked.find(x => x.student_id === r.student_id));
    if (rows.every(Boolean)) {
      const semAverages = rows.map(x => x.average);
      ranked.push({
        student_id: r.student_id,
        full_name: r.full_name,
        login_id: r.login_id,
        semAverages,
        average: round(semAverages.reduce((a, b) => a + b, 0) / semAverages.length)
      });
    }
  });
  giveRanks(ranked, 'average');
  return {
    available: ranked.length > 0,
    semesters,
    ranked,
    reason: ranked.length ? '' : 'It appears when the marks of both semesters are approved for the class.'
  };
};