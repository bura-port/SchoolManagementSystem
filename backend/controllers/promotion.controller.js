
const db = require('../config/database');
const { canRegister } = require('../services/yearService');
const { isLastGrade } = require('../services/classService');

// List all promotion requests
exports.list = async (req, res, next) => {
  try {
    const rows = await db.all(`
      SELECT
        r.id,
        r.status,
        r.note,
        r.created_at,
        r.decided_at,
        st.full_name,
        u.login_id,
        fc.name AS from_class,
        tc.name AS to_class,
        y.name AS year_name
      FROM promotion_requests r
      JOIN students st ON st.user_id = r.student_id
      JOIN users u ON u.id = r.student_id
      JOIN classes fc ON fc.id = r.from_class_id
      JOIN classes tc ON tc.id = r.to_class_id
      JOIN academic_years y ON y.id = r.academic_year_id
      ORDER BY
        CASE r.status
          WHEN 'pending' THEN 0
          ELSE 1
        END,
        r.created_at DESC
    `);

    res.json(rows);
  } catch (err) {
    next(err);
  }
};

// Check whether student registration is currently open
exports.status = async (req, res, next) => {
  try {
    const year = await db.get(`
      SELECT id, name
      FROM academic_years
      WHERE is_current = 1
      LIMIT 1
    `);

    const pendingRow = await db.get(`
      SELECT COUNT(*) AS n
      FROM promotion_requests
      WHERE status = 'pending'
    `);

    const pending = Number(pendingRow.n);

    if (!year) {
      return res.json({
        year: null,
        open: false,
        eligible: 0,
        pending,
        message:
          'No academic year is current yet. Set a semester as current on the Academic terms page.'
      });
    }

    const students = await db.all(`
      SELECT
        s.year_id,
        y.name AS year_name,
        c.name AS class_name,
        (
          SELECT r.status
          FROM promotion_requests r
          WHERE r.student_id = s.user_id
            AND r.academic_year_id = ?
          LIMIT 1
        ) AS request_status
      FROM students s
      JOIN classes c ON c.id = s.class_id
      LEFT JOIN academic_years y ON y.id = s.year_id
    `, [year.id]);

    // Grade 12 students are not eligible for further promotion.
    const candidates = students.filter(s =>
      Number(s.year_id) !== Number(year.id) &&
      canRegister(s.year_name, year.name) &&
      !isLastGrade(s.class_name)
    );

    const open = candidates.length > 0;

    const eligible = candidates.filter(s =>
      !s.request_status || s.request_status === 'rejected'
    ).length;

    res.json({
      year: year.name,
      open,
      eligible,
      pending,
      message: open
        ? `Registration is OPEN for ${year.name}. ${eligible} student(s) can still send a request (to the next grade only).`
        : 'Registration is CLOSED. It opens for a student when you set a semester of the academic year after their current one as current (Academic terms page). Grade 12 students are not offered registration.'
    });
  } catch (err) {
    next(err);
  }
};

// Approve one promotion request.
// The student's ID remains unchanged.
const approveOne = async (tx, id) => {
  const request = await tx.get(`
    SELECT *
    FROM promotion_requests
    WHERE id = ? AND status = 'pending'
    FOR UPDATE
  `, [id]);

  if (!request) {
    return false;
  }

  await tx.run(`
    UPDATE students
    SET class_id = ?, year_id = ?
    WHERE user_id = ?
  `, [
    request.to_class_id,
    request.academic_year_id,
    request.student_id
  ]);

  await tx.run(`
    INSERT INTO enrollments
      (student_id, academic_year_id, class_id)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE
      class_id = VALUES(class_id)
  `, [
    request.student_id,
    request.academic_year_id,
    request.to_class_id
  ]);

  await tx.run(`
    UPDATE promotion_requests
    SET status = 'approved',
        decided_at = UTC_TIMESTAMP()
    WHERE id = ?
  `, [id]);

  return true;
};

// Approve one request
exports.approve = async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid request ID' });
    }

    const approved = await db.transaction(async tx => {
      return await approveOne(tx, id);
    });

    if (!approved) {
      return res.status(404).json({
        error: 'Request not found or already decided'
      });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};

// Approve all pending requests
exports.approveAll = async (req, res, next) => {
  try {
    const count = await db.transaction(async tx => {
      const pending = await tx.all(`
        SELECT id
        FROM promotion_requests
        WHERE status = 'pending'
        ORDER BY id
        FOR UPDATE
      `);

      let approvedCount = 0;

      for (const request of pending) {
        if (await approveOne(tx, request.id)) {
          approvedCount++;
        }
      }

      return approvedCount;
    });

    res.json({ count });
  } catch (err) {
    next(err);
  }
};

// Reject one promotion request
exports.reject = async (req, res, next) => {
  try {
    const note =
      String((req.body && req.body.note) || '').trim().slice(0, 200) || null;

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid request ID' });
    }

    const result = await db.run(`
      UPDATE promotion_requests
      SET status = 'rejected',
          note = ?,
          decided_at = UTC_TIMESTAMP()
      WHERE id = ? AND status = 'pending'
    `, [note, id]);

    if (!result.changes) {
      return res.status(404).json({
        error: 'Request not found or already decided'
      });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
};
