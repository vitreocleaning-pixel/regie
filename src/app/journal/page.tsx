import { Panel, Shell } from "@/components/shell";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";

export default async function JournalPage() {
  const user = await requireUser();
  const scope = visibleClientFilter(user);
  const rows = (
    user.role === "client"
      ? getDb()
          .prepare(
            `SELECT audit_log.action, audit_log.detail, audit_log.created_at, audit_log.client_id
             FROM audit_log JOIN clients ON clients.id = audit_log.client_id
             WHERE ${scope.sql}
             ORDER BY audit_log.created_at DESC LIMIT 80`,
          )
          .all(...scope.params)
      : getDb().prepare("SELECT action, detail, created_at, client_id FROM audit_log ORDER BY created_at DESC LIMIT 80").all()
  ) as { action: string; detail: string; created_at: string; client_id: string | null }[];

  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Journal</h1>
      <Panel title="Historique des actions">
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Aucune action.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {rows.map((row, index) => (
              <li key={`${row.created_at}-${index}`}>
                {row.created_at} · {row.action} · {row.detail}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
