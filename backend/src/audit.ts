import type { Queryable } from "./db";

export interface AuditEntry {
  editorId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
  isDemonstration?: boolean;
}

export async function audit(db: Queryable, e: AuditEntry): Promise<void> {
  await db.query(
    `INSERT INTO audit_log (editor_id, actor_label, action, entity_type, entity_id, details, is_demonstration)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      e.editorId ?? null,
      e.actorLabel,
      e.action,
      e.entityType,
      e.entityId,
      JSON.stringify(e.details ?? {}),
      e.isDemonstration ?? false,
    ],
  );
}
