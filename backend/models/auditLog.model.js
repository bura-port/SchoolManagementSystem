const db = require('../config/database');

const auditLogModel = {
  create({ actorId = null, action, targetType, targetId = null, details = null }) {
    const stmt = db.prepare(`
      INSERT INTO audit_log (actor_id, action, target_type, target_id, details)
      VALUES (?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      actorId,
      action,
      targetType,
      targetId !== null && targetId !== undefined ? String(targetId) : null,
      details !== null && details !== undefined ? String(details) : null
    );
    return info.lastInsertRowid;
  },

  findRecent(limit = 50) {
    return db
      .prepare(`
        SELECT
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
        LIMIT ?
      `)
      .all(limit);
  },
};

module.exports = auditLogModel;