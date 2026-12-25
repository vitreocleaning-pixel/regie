import { getDb, newId, nowIso } from "./db";

export function writeAudit(input: {
  actorId?: string | null;
  clientId?: string | null;
  action: string;
  detail: string;
}) {
  getDb()
    .prepare(
      "INSERT INTO audit_log (id, actor_id, client_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(newId(), input.actorId ?? null, input.clientId ?? null, input.action, input.detail, nowIso());
}
