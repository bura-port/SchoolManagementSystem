
const db = require('../config/database');

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const MAX_PERIODS = 8;

// Get the 8 period rows with their time labels
async function periods() {
  const rows = await db.all(
    'SELECT period, label FROM timetable_periods'
  );

  const labels = new Map(
    rows.map(row => [Number(row.period), row.label])
  );

  return Array.from(
    { length: MAX_PERIODS },
    (_, i) => ({
      period: i + 1,
      label: labels.get(i + 1) || ''
    })
  );
}

// Get the teachers assigned to each subject in a class
async function teacherMap(classId) {
  const rows = await db.all(
    `SELECT a.subject_id, t.full_name
     FROM assignments a
     JOIN teachers t ON t.user_id = a.teacher_id
     WHERE a.class_id = ?`,
    [classId]
  );

  return Object.fromEntries(
    rows.map(row => [row.subject_id, row.full_name])
  );
}

// ---------- Management: Get timetable ----------
exports.managementGet = async (req, res, next) => {
  try {
    const classId = Number(req.query.classId);

    const cls = await db.get(
      'SELECT id, name FROM classes WHERE id = ?',
      [classId]
    );

    if (!cls) {
      return res.status(400).json({
        error: 'Choose a class'
      });
    }

    const [periodList, subjects, teachers, slots] =
      await Promise.all([
        periods(),

        db.all(
          'SELECT id, name FROM subjects ORDER BY name'
        ),

        teacherMap(classId),

        db.all(
          `SELECT day, period, subject_id
           FROM timetable_slots
           WHERE class_id = ?
           ORDER BY day, period`,
          [classId]
        )
      ]);

    return res.json({
      class: cls,
      periods: periodList,
      subjects,
      teachers,
      slots
    });
  } catch (error) {
    next(error);
  }
};

// ---------- Management: Save timetable ----------
exports.managementSave = async (req, res, next) => {
  try {
    const body = req.body || {};
    const classId = Number(body.classId);

    const cls = await db.get(
      'SELECT id, name FROM classes WHERE id = ?',
      [classId]
    );

    if (!cls) {
      return res.status(400).json({
        error: 'Choose a class'
      });
    }

    // Get valid subject IDs
    const subjectRows = await db.all(
      'SELECT id FROM subjects'
    );

    const subjectIds = new Set(
      subjectRows.map(subject => Number(subject.id))
    );

    const seen = new Set();
    const clean = [];

    // Validate submitted timetable slots
    for (const s of Array.isArray(body.slots) ? body.slots : []) {
      const day = Number(s.day);
      const period = Number(s.period);
      const subjectId = Number(s.subjectId);

      const valid =
        Number.isInteger(day) &&
        day >= 1 &&
        day <= 6 &&
        Number.isInteger(period) &&
        period >= 1 &&
        period <= MAX_PERIODS &&
        subjectIds.has(subjectId);

      if (!valid) {
        return res.status(400).json({
          error: 'The timetable has an entry that is not valid.'
        });
      }

      const key = day + '|' + period;

      if (seen.has(key)) {
        return res.status(400).json({
          error: 'A lesson appears twice in the same period.'
        });
      }

      seen.add(key);

      clean.push({
        day,
        period,
        subjectId
      });
    }

    // Check whether a teacher is already teaching another class
    // at the same day and period.
    for (const s of clean) {
      const assignment = await db.get(
        `SELECT teacher_id
         FROM assignments
         WHERE class_id = ?
           AND subject_id = ?`,
        [classId, s.subjectId]
      );

      if (!assignment) {
        continue;
      }

      const clash = await db.get(
        `SELECT c.name AS class_name
         FROM timetable_slots ts
         JOIN assignments a
           ON a.class_id = ts.class_id
           AND a.subject_id = ts.subject_id
         JOIN classes c ON c.id = ts.class_id
         WHERE ts.day = ?
           AND ts.period = ?
           AND ts.class_id != ?
           AND a.teacher_id = ?`,
        [
          s.day,
          s.period,
          classId,
          assignment.teacher_id
        ]
      );

      if (clash) {
        const teacher = await db.get(
          'SELECT full_name FROM teachers WHERE user_id = ?',
          [assignment.teacher_id]
        );

        const teacherName = teacher
          ? teacher.full_name
          : 'This teacher';

        return res.status(409).json({
          error:
            teacherName +
            ' is already teaching ' +
            clash.class_name +
            ' on ' +
            DAYS[s.day - 1] +
            ', period ' +
            s.period +
            '. Choose another time.'
        });
      }
    }

    // Save all timetable changes in one transaction
    await db.transaction(async tx => {
      // Remove the existing timetable for this class
      await tx.run(
        'DELETE FROM timetable_slots WHERE class_id = ?',
        [classId]
      );

      // Insert the new timetable slots
      for (const s of clean) {
        await tx.run(
          `INSERT INTO timetable_slots
            (class_id, day, period, subject_id)
           VALUES (?, ?, ?, ?)`,
          [
            classId,
            s.day,
            s.period,
            s.subjectId
          ]
        );
      }

      // Save or update period labels
      const submittedPeriods = Array.isArray(body.periods)
        ? body.periods
        : [];

      for (const p of submittedPeriods) {
        const period = Number(p.period);

        if (
          Number.isInteger(period) &&
          period >= 1 &&
          period <= MAX_PERIODS
        ) {
          await tx.run(
            `INSERT INTO timetable_periods
              (period, label)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE
              label = VALUES(label)`,
            [
              period,
              String(p.label || '').trim().slice(0, 30)
            ]
          );
        }
      }
    });

    return res.json({ ok: true });
  } catch (error) {
    next(error);
  }
};

// ---------- Teacher: Get own lessons ----------
exports.teacherGet = async (req, res, next) => {
  try {
    const teacherId = req.session.user.id;

    const [periodList, slots] = await Promise.all([
      periods(),

      db.all(
        `SELECT
           ts.day,
           ts.period,
           c.name AS class_name,
           s.name AS subject_name
         FROM timetable_slots ts
         JOIN assignments a
           ON a.class_id = ts.class_id
           AND a.subject_id = ts.subject_id
           AND a.teacher_id = ?
         JOIN classes c ON c.id = ts.class_id
         JOIN subjects s ON s.id = ts.subject_id
         ORDER BY ts.day, ts.period`,
        [teacherId]
      )
    ]);

    return res.json({
      periods: periodList,
      slots
    });
  } catch (error) {
    next(error);
  }
};

// ---------- Student: Get own class timetable ----------
exports.studentGet = async (req, res, next) => {
  try {
    const studentId = req.session.user.id;

    const me = await db.get(
      `SELECT
         s.class_id,
         c.name AS class_name
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.user_id = ?`,
      [studentId]
    );

    if (!me) {
      return res.status(404).json({
        error: 'Student not found'
      });
    }

    const [periodList, slots] = await Promise.all([
      periods(),

      db.all(
        `SELECT
           ts.day,
           ts.period,
           s.name AS subject_name,
           t.full_name AS teacher_name
         FROM timetable_slots ts
         JOIN subjects s ON s.id = ts.subject_id
         LEFT JOIN assignments a
           ON a.class_id = ts.class_id
           AND a.subject_id = ts.subject_id
         LEFT JOIN teachers t ON t.user_id = a.teacher_id
         WHERE ts.class_id = ?
         ORDER BY ts.day, ts.period`,
        [me.class_id]
      )
    ]);

    return res.json({
      class_name: me.class_name,
      periods: periodList,
      slots
    });
  } catch (error) {
    next(error);
  }
};
