const db = require('../backend/config/database');

if (process.argv[2] === 'clear') {
  db.exec('DELETE FROM marks');
  console.log('All marks cleared.');
  process.exit(0);
}

const student = db.prepare('SELECT user_id FROM students ORDER BY user_id LIMIT 1').get();
const subject = db.prepare('SELECT id FROM subjects LIMIT 1').get();
const sem = db.prepare('SELECT id FROM semesters WHERE is_current = 1').get();
const admin = db.prepare("SELECT id FROM users WHERE role = 'management' LIMIT 1").get();

if (!student || !subject || !sem) {
  console.log('You need a student, a subject and a current semester first.');
  process.exit(1);
}

db.prepare(
  "INSERT OR REPLACE INTO marks (student_id, subject_id, semester_id, score, status, entered_by) VALUES (?, ?, ?, 85, 'approved', ?)"
).run(student.user_id, subject.id, sem.id, admin.id);
console.log('Test mark added.');