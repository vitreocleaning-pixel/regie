import { writeAudit } from "./audit";
import type { SessionUser } from "./types";
import { visibleClientFilter } from "./auth";
import { cloudinaryConfigured, ensurePublicationMediaHosted } from "./cloudinary";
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

export async function validateNextWeek(user: SessionUser) {
  const bounds = windowBounds();
  const scope = clientClause(user);
  const rows = getDb()
    .prepare(
      `SELECT publications.id, publications.client_id, contents.media_id
       FROM publications
       JOIN contents ON contents.id = publications.content_id
       WHERE publications.status = 'en_validation' AND publications.scheduled_at >= ? AND publications.scheduled_at < ? AND ${scope.sql}`,
    )
    .all(bounds.start, bounds.end, ...scope.params) as { id: string; client_id: string; media_id: string | null }[];
  const decide = getDb().prepare("UPDATE publications SET status = 'valide', last_error = '', updated_at = ? WHERE id = ?");
  const fail = getDb().prepare("UPDATE publications SET last_error = ?, updated_at = ? WHERE id = ?");
  const approval = getDb().prepare(
    `INSERT INTO approvals (id, publication_id, client_id, decision, comment, actor_id, created_at)
     VALUES (?, ?, ?, 'valide', ?, ?, ?)`,
  );
  const stamp = nowIso();
  let accepted = 0;
  for (const row of rows) {
    if (row.media_id) {
      if (!cloudinaryConfigured()) {
        fail.run("Cloudinary n'est pas configuré. La validation avec média est bloquée.", stamp, row.id);
        continue;
      }
      try {
        await ensurePublicationMediaHosted(row.id);
      } catch (error) {
        fail.run(error instanceof Error ? error.message : "Envoi Cloudinary refusé.", stamp, row.id);
        continue;
      }
    }
    decide.run(stamp, row.id);
    approval.run(newId(), row.id, row.client_id, "Validation groupée des 7 prochains jours.", user.id, stamp);
    accepted += 1;
  }
  writeAudit({
    actorId: user.id,
    action: "semaine.validee",
    detail: `${accepted} publication(s) validée(s). Aucun envoi.`,
  });
  return accepted;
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
