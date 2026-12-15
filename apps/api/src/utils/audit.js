export function writeAuditLog(db, {
  entityType,
  entityId,
  action,
  actorId,
  actorRole,
  reason = null,
  before = null,
  after = null
}) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      entity_type, entity_id, action, actor_id, actor_role, reason, before_json, after_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    entityType,
    entityId,
    action,
    actorId,
    actorRole,
    reason,
    before ? JSON.stringify(before) : null,
    after ? JSON.stringify(after) : null,
    new Date().toISOString()
  );
}
