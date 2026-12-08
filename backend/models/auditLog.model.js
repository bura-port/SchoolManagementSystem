
const db = require('../config/database');

const auditLogModel = {
  async create({
    actorId = null,
    action,
    targetType,
    targetId = null,
    details = null
  }) {
    const result = await db.run(
      `INSERT INTO audit_log
       (actor_id, action, target_type, target_id, details)
       VALUES (?, ?, ?, ?, ?)`,
      [
        actorId,
        action,
        targetType,
        targetId !== null && targetId !== undefined
          ? String(targetId)
          : null,
        details !== null && details !== undefined
          ? String(details)
          : null
      ]
    );

    return result.insertId;
  },

  async findRecent(limit = 50) {
    return await db.all(
      `SELECT
         al.id,
         al.actor_id,
         u.login_id AS actor_login_id,
         u.role AS actor_role,
         al.action,
         al.target_type,
         al.target_id,
         al.details,
         al.created_at
       FROM audit_log al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.id DESC
       LIMIT ?`,
      [limit]
    );
  }
};

module.exports = auditLogModel;
