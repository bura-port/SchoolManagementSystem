
const db = require('../config/database');

const Class = require('../models/class.model');
const Subject = require('../models/subject.model');
const Teacher = require('../models/teacher.model');
const Student = require('../models/student.model');
const Assignment = require('../models/assignment.model');
const Term = require('../models/term.model');
const User = require('../models/user.model');

/* ---------- Shared helpers ---------- */

function cleanName(value) {
  const name = String(value || '').trim();
  return name.length >= 1 && name.length <= 50 ? name : null;
}

function cleanPerson(body) {
  const fullName = String(body.fullName || '').trim();

  if (fullName.length < 2 || fullName.length > 80) {
    return {
      error: 'Enter the full name (2 to 80 characters)'
    };
  }

  return { fullName };
}


function sendError(res, err) {
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      error: 'That name or record already exists'
    });
  }

  if (
    err.code === 'ER_NO_REFERENCED_ROW_2' ||
    err.code === 'ER_ROW_IS_REFERENCED_2'
  ) {
    return res.status(409).json({
      error: 'It is in use and cannot be deleted'
    });
  }

  console.error(err);

  return res.status(500).json({
    error: 'Server error'
  });
}


/* ---------- Classes and subjects ---------- */

function makeHandlers(Model) {
  return {
    list: async (req, res, next) => {
      try {
        return res.json(await Model.all());
      } catch (err) {
        return next(err);
      }
    },

    add: async (req, res, next) => {
      const name = cleanName(req.body.name);

      if (!name) {
        return res.status(400).json({
          error: 'Enter a name (1 to 50 characters)'
        });
      }

      try {
        await Model.create(name);

        return res.status(201).json({
          ok: true
        });
      } catch (err) {
        return sendError(res, err);
      }
    },

    remove: async (req, res, next) => {
      try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({
            error: 'Invalid ID'
          });
        }

        await Model.remove(id);

        return res.json({
          ok: true
        });
      } catch (err) {
        return sendError(res, err);
      }
    }
  };
}

exports.classes = makeHandlers(Class);
exports.subjects = makeHandlers(Subject);

/* ---------- Teachers ---------- */

exports.teachers = {
  list: async (req, res, next) => {
    try {
      return res.json(await Teacher.all());
    } catch (err) {
      return next(err);
    }
  },

  add: async (req, res, next) => {
    const p = cleanPerson(req.body);

    if (p.error) {
      return res.status(400).json({
        error: p.error
      });
    }

    try {
      const loginId = await Teacher.create(p.fullName);

      return res.status(201).json({
        loginId
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  setActive: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid teacher ID'
        });
      }

      const result = await Teacher.setActive(
        id,
        Boolean(req.body.active)
      );

      if (!result.changes) {
        return res.status(404).json({
          error: 'Teacher not found'
        });
      }

      return res.json({
        ok: true
      });
    } catch (err) {
      return next(err);
    }
  }
};

/* ---------- Students ---------- */

async function validClass(value) {
  const classId = Number(value);

  if (!Number.isSafeInteger(classId) || classId <= 0) {
    return null;
  }

  const classes = await Class.all();

  return classes.some(c => Number(c.id) === classId)
    ? classId
    : null;
}

exports.students = {
  list: async (req, res, next) => {
    try {
      const yearId = req.query.yearId
        ? Number(req.query.yearId)
        : null;

      if (
        req.query.yearId &&
        (!Number.isSafeInteger(yearId) || yearId <= 0)
      ) {
        return res.status(400).json({
          error: 'Invalid academic year'
        });
      }

      return res.json(await Student.all(yearId));
    } catch (err) {
      return next(err);
    }
  },

  add: async (req, res, next) => {
    const p = cleanPerson(req.body);

    if (p.error) {
      return res.status(400).json({
        error: p.error
      });
    }

    try {
      const classId = await validClass(req.body.classId);

      if (!classId) {
        return res.status(400).json({
          error: 'Choose a class'
        });
      }

      const loginId = await Student.create(
        p.fullName,
        classId
      );

      return res.status(201).json({
        loginId
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  setActive: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid student ID'
        });
      }

      const result = await Student.setActive(
        id,
        Boolean(req.body.active)
      );

      if (!result.changes) {
        return res.status(404).json({
          error: 'Student not found'
        });
      }

      return res.json({
        ok: true
      });
    } catch (err) {
      return next(err);
    }
  },

  setClass: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid student ID'
        });
      }

      const classId = await validClass(req.body.classId);

      if (!classId) {
        return res.status(400).json({
          error: 'Choose a class'
        });
      }

      // The migrated student model uses moveClass(), not setClass().
      const moved = await Student.moveClass(id, classId);

      if (!moved) {
        return res.status(404).json({
          error: 'Student not found'
        });
      }

      return res.json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  }
};

/* ---------- Password reset ---------- */

exports.resetPassword = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        error: 'Invalid user ID'
      });
    }

    const result = await User.resetToDefault(id);

    if (!result) {
      return res.status(404).json({
        error: 'Teacher or student not found'
      });
    }

    return res.json({
      ok: true
    });
  } catch (err) {
    return next(err);
  }
};

/* ---------- Dashboard statistics ---------- */

exports.stats = async (req, res, next) => {
  try {
    const [
      studentTotal,
      studentActive,
      teacherTotal,
      teacherActive,
      classTotal,
      subjectTotal,
      assignmentTotal,
      perClass
    ] = await Promise.all([
      db.get('SELECT COUNT(*) AS n FROM students'),

      db.get(`
        SELECT COUNT(*) AS n
        FROM students s
        JOIN users u ON u.id = s.user_id
        WHERE u.is_active = 1
      `),

      db.get('SELECT COUNT(*) AS n FROM teachers'),

      db.get(`
        SELECT COUNT(*) AS n
        FROM teachers t
        JOIN users u ON u.id = t.user_id
        WHERE u.is_active = 1
      `),

      db.get('SELECT COUNT(*) AS n FROM classes'),

      db.get('SELECT COUNT(*) AS n FROM subjects'),

      db.get('SELECT COUNT(*) AS n FROM assignments'),

      db.all(`
        SELECT c.name, COUNT(s.user_id) AS count
        FROM classes c
        LEFT JOIN students s ON s.class_id = c.id
        GROUP BY c.id, c.name
        ORDER BY c.name
      `)
    ]);

    return res.json({
      students: {
        total: Number(studentTotal.n),
        active: Number(studentActive.n)
      },

      teachers: {
        total: Number(teacherTotal.n),
        active: Number(teacherActive.n)
      },

      classes: Number(classTotal.n),
      subjects: Number(subjectTotal.n),
      assignments: Number(assignmentTotal.n),
      perClass
    });
  } catch (err) {
    return next(err);
  }
};

/* ---------- Teacher assignments ---------- */

exports.assignments = {
  list: async (req, res, next) => {
    try {
      return res.json(await Assignment.all());
    } catch (err) {
      return next(err);
    }
  },

  add: async (req, res, next) => {
    try {
      const teacherId = Number(req.body.teacherId);
      const classId = Number(req.body.classId);
      const subjectId = Number(req.body.subjectId);

      if (
        !Number.isSafeInteger(teacherId) || teacherId <= 0 ||
        !Number.isSafeInteger(classId) || classId <= 0 ||
        !Number.isSafeInteger(subjectId) || subjectId <= 0
      ) {
        return res.status(400).json({
          error: 'Choose a valid teacher, class, and subject'
        });
      }

      const teacher = await db.get(
        `SELECT 1 AS valid
         FROM users
         WHERE id = ? AND role = 'teacher' AND is_active = 1`,
        [teacherId]
      );

      if (!teacher) {
        return res.status(400).json({
          error: 'Choose an active teacher'
        });
      }

      const classes = await Class.all();

      if (!classes.some(c => Number(c.id) === classId)) {
        return res.status(400).json({
          error: 'Choose a class'
        });
      }

      const subjects = await Subject.all();

      if (!subjects.some(s => Number(s.id) === subjectId)) {
        return res.status(400).json({
          error: 'Choose a subject'
        });
      }

      await Assignment.create(
        teacherId,
        classId,
        subjectId
      );

      return res.status(201).json({
        ok: true
      });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          error: 'That class and subject already has a teacher'
        });
      }

      return sendError(res, err);
    }
  },

  remove: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid assignment ID'
        });
      }

      await Assignment.remove(id);

      return res.json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  }
};

/* ---------- Academic years and semesters ---------- */

exports.terms = {
  list: async (req, res, next) => {
    try {
      const [years, semesters] = await Promise.all([
        Term.years(),
        Term.semesters()
      ]);

      return res.json({
        years,
        semesters
      });
    } catch (err) {
      return next(err);
    }
  },

  addYear: async (req, res, next) => {
    const name = cleanName(req.body.name);

    if (!name) {
      return res.status(400).json({
        error: 'Enter a name, e.g. 2026/2027'
      });
    }

    try {
      await Term.createYear(name);

      return res.status(201).json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  addSemester: async (req, res, next) => {
    const name = cleanName(req.body.name);
    const yearId = Number(req.body.yearId);

    if (!name) {
      return res.status(400).json({
        error: 'Enter a semester name, e.g. Semester 1'
      });
    }

    if (!Number.isSafeInteger(yearId) || yearId <= 0) {
      return res.status(400).json({
        error: 'Choose an academic year'
      });
    }

    try {
      const years = await Term.years();

      if (!years.some(y => Number(y.id) === yearId)) {
        return res.status(400).json({
          error: 'Choose an academic year'
        });
      }

      await Term.createSemester(yearId, name);

      return res.status(201).json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  setCurrent: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid semester ID'
        });
      }

      const result = await Term.setCurrent(id);

      if (!result) {
        return res.status(404).json({
          error: 'Semester not found'
        });
      }

      return res.json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  removeSemester: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid semester ID'
        });
      }

      await Term.removeSemester(id);

      return res.json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  },

  removeYear: async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).json({
          error: 'Invalid academic year ID'
        });
      }

      await Term.removeYear(id);

      return res.json({
        ok: true
      });
    } catch (err) {
      return sendError(res, err);
    }
  }
};

/* ---------- Marks approval ---------- */

async function submittedInGroup(semesterId, classId, subjectId) {
  const rows = await db.all(`
    SELECT m.id
    FROM marks m
    JOIN students st ON st.user_id = m.student_id
    WHERE
      m.semester_id = ?
      AND m.subject_id = ?
      AND st.class_id = ?
      AND m.status = 'submitted'
  `, [
    semesterId,
    subjectId,
    classId
  ]);

  return rows.map(row => row.id);
}

async function decide(adminId, ids, status, note) {
  return db.transaction(async (tx) => {
    for (const id of ids) {
      const result = await tx.run(
        `UPDATE marks
         SET status = ?,
             return_note = ?,
             updated_at = UTC_TIMESTAMP()
         WHERE id = ? AND status = 'submitted'`,
        [status, note, id]
      );

      // Only create audit history when the mark was actually updated.
      if (result.changes > 0) {
        await tx.run(
          `INSERT INTO audit_log
            (mark_id, changed_by, action, old_value, new_value)
           VALUES (?, ?, ?, ?, ?)`,
          [
            id,
            adminId,
            status === 'approved' ? 'approve' : 'return',
            'submitted',
            status
          ]
        );
      }
    }
  });
}

function decideHandler(status) {
  return async (req, res, next) => {
    try {
      const semesterId = Number(req.body.semesterId);
      const classId = Number(req.body.classId);
      const subjectId = Number(req.body.subjectId);

      const note = String(req.body.note || '')
        .trim()
        .slice(0, 200);

      if (
        !Number.isSafeInteger(semesterId) || semesterId <= 0 ||
        !Number.isSafeInteger(classId) || classId <= 0 ||
        !Number.isSafeInteger(subjectId) || subjectId <= 0
      ) {
        return res.status(400).json({
          error: 'Choose a valid semester, class, and subject'
        });
      }

      if (status === 'returned' && !note) {
        return res.status(400).json({
          error: 'Write a note telling the teacher what to correct'
        });
      }

      const ids = await submittedInGroup(
        semesterId,
        classId,
        subjectId
      );

      if (!ids.length) {
        return res.status(400).json({
          error: 'There are no submitted marks to review'
        });
      }

      await decide(
        req.session.user.id,
        ids,
        status,
        status === 'returned' ? note : null
      );

      return res.json({
        count: ids.length
      });
    } catch (err) {
      return next(err);
    }
  };
}

exports.marks = {
  list: async (req, res, next) => {
    try {
      const current = await db.get(
        `SELECT id
         FROM semesters
         WHERE is_current = 1
         LIMIT 1`
      );

      const requestedSemester = req.query.semesterId
        ? Number(req.query.semesterId)
        : null;

      if (
        req.query.semesterId &&
        (!Number.isSafeInteger(requestedSemester) ||
          requestedSemester <= 0)
      ) {
        return res.status(400).json({
          error: 'Invalid semester ID'
        });
      }

      const semesterId = requestedSemester ||
        (current ? Number(current.id) : null);

      if (!semesterId) {
        return res.json({
          groups: []
        });
      }

      const rows = await db.all(`
        SELECT
          m.id,
          m.score,
          m.status,
          m.return_note,
          st.full_name,
          u.login_id,
          st.class_id,
          m.subject_id,
          c.name AS class_name,
          sub.name AS subject_name,
          t.full_name AS teacher_name
        FROM marks m
        JOIN students st ON st.user_id = m.student_id
        JOIN users u ON u.id = m.student_id
        JOIN classes c ON c.id = st.class_id
        JOIN subjects sub ON sub.id = m.subject_id
        LEFT JOIN assignments a
          ON a.class_id = st.class_id
          AND a.subject_id = m.subject_id
        LEFT JOIN teachers t ON t.user_id = a.teacher_id
        WHERE m.semester_id = ?
        ORDER BY c.name, sub.name, st.full_name
      `, [semesterId]);

      const groups = [];
      const groupMap = new Map();

      for (const row of rows) {
        const key = `${row.class_id}-${row.subject_id}`;

        let group = groupMap.get(key);

        if (!group) {
          group = {
            semester_id: semesterId,
            class_id: row.class_id,
            subject_id: row.subject_id,
            class_name: row.class_name,
            subject_name: row.subject_name,
            teacher_name: row.teacher_name,
            counts: {
              draft: 0,
              submitted: 0,
              approved: 0,
              returned: 0
            },
            marks: []
          };

          groupMap.set(key, group);
          groups.push(group);
        }

        if (Object.prototype.hasOwnProperty.call(
          group.counts,
          row.status
        )) {
          group.counts[row.status]++;
        }

        group.marks.push({
          full_name: row.full_name,
          login_id: row.login_id,
          score: row.score,
          status: row.status,
          return_note: row.return_note
        });
      }

      return res.json({
        groups
      });
    } catch (err) {
      return next(err);
    }
  },

  approve: decideHandler('approved'),

  sendBack: decideHandler('returned')
};
