import { writeAudit } from "./audit";
import type { SessionUser } from "./types";
import { visibleClientFilter } from "./auth";
import { getDb, newId, nowIso } from "./db";

function windowBounds() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

function clientClause(user: SessionUser) {
  const scope = visibleClientFilter(user);
  return {
    sql: `client_id IN (SELECT clients.id FROM clients WHERE ${scope.sql})`,
    params: scope.params,
  };
}

export function submitNextWeek(user: SessionUser) {
  const bounds = windowBounds();
  const scope = clientClause(user);
  const result = getDb()
    .prepare(
      `UPDATE publications
       SET status = 'en_validation', last_error = '', updated_at = ?
       WHERE status IN ('brouillon', 'refuse', 'echec')
         AND scheduled_at >= ? AND scheduled_at < ?
         AND ${scope.sql}`,
    )
    .run(nowIso(), bounds.start, bounds.end, ...scope.params) as { changes?: number };
  writeAudit({
    actorId: user.id,
    action: "semaine.soumise",
    detail: `${result.changes} publication(s) des 7 prochains jours envoyée(s) en validation.`,
  });
  return result.changes;
}

export function validateNextWeek(user: SessionUser) {
  const bounds = windowBounds();
  const scope = clientClause(user);
  const rows = getDb()
    .prepare(
      `SELECT id, client_id FROM publications
       WHERE status = 'en_validation' AND scheduled_at >= ? AND scheduled_at < ? AND ${scope.sql}`,
    )
    .all(bounds.start, bounds.end, ...scope.params) as { id: string; client_id: string }[];
  const decide = getDb().prepare("UPDATE publications SET status = 'valide', updated_at = ? WHERE id = ?");
  const approval = getDb().prepare(
    `INSERT INTO approvals (id, publication_id, client_id, decision, comment, actor_id, created_at)
     VALUES (?, ?, ?, 'valide', ?, ?, ?)`,
  );
  const stamp = nowIso();
  for (const row of rows) {
    decide.run(stamp, row.id);
    approval.run(newId(), row.id, row.client_id, "Validation groupée des 7 prochains jours.", user.id, stamp);
  }
  writeAudit({
    actorId: user.id,
    action: "semaine.validee",
    detail: `${rows.length} publication(s) validée(s). Aucun envoi.`,
  });
  return rows.length;
}

export function scheduleNextWeek(user: SessionUser) {
  const bounds = windowBounds();
  const scope = clientClause(user);
  const required = getDb().prepare("SELECT value FROM settings WHERE key = ?").get("human_approval_required") as {
    value: string;
  };
  if (required.value !== "1") {
    throw new Error("La programmation groupée exige que la validation humaine reste active.");
  }
  const result = getDb()
    .prepare(
      `UPDATE publications
       SET status = 'programme', updated_at = ?
       WHERE status = 'valide' AND scheduled_at IS NOT NULL AND scheduled_at >= ? AND scheduled_at < ? AND ${scope.sql}`,
    )
    .run(nowIso(), bounds.start, bounds.end, ...scope.params) as { changes?: number };
  writeAudit({
    actorId: user.id,
    action: "semaine.programmee",
    detail: `${result.changes} publication(s) programmée(s). L'envoi attend l'heure du créneau et une connexion réelle.`,
  });
  return result.changes;
}
