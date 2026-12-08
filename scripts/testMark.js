const db = require('../backend/config/database');

(async () => {
  try {
    if (process.argv[2] === 'clear') {
      await db.run('DELETE FROM audit_log');
      await db.run('DELETE FROM marks');
      console.log('All marks cleared.');
      return;
    }

    const student = await db.get('SELECT user_id FROM students ORDER BY user_id LIMIT 1');
    const subject = await db.get('SELECT id FROM subjects LIMIT 1');
    const sem = await db.get('SELECT id FROM semesters WHERE is_current = 1');
    const admin = await db.get("SELECT id FROM users WHERE role = 'management' LIMIT 1");

    if (!student || !subject || !sem || !admin) {
      console.log('You need a student, a subject, a current semester and an admin first.');
      process.exitCode = 1;
      return;
    }

    await db.run(
      `INSERT INTO marks (student_id, subject_id, semester_id, component, score, status, entered_by)
       VALUES (?, ?, ?, 'final', 85, 'approved', ?)
       ON DUPLICATE KEY UPDATE score = 85, status = 'approved'`,
      [student.user_id, subject.id, sem.id, admin.id]
    );
    console.log('Test mark added.');
  } catch (err) {
    console.error('Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
})();
