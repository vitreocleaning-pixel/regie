import { NetworkChip } from "@/components/network-chip";
import { Panel, Shell } from "@/components/shell";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { labelStatus } from "@/lib/labels";

export default async function CalendarPage() {
  const user = await requireUser();
  const scope = visibleClientFilter(user);
  const rows = getDb()
    .prepare(
      `SELECT publications.id, publications.network, publications.status, publications.scheduled_at, publications.last_error, clients.name, contents.title
       FROM publications
       JOIN clients ON clients.id = publications.client_id
       JOIN contents ON contents.id = publications.content_id
       WHERE publications.scheduled_at IS NOT NULL AND ${scope.sql}
       ORDER BY publications.scheduled_at`,
    )
    .all(...scope.params) as {
    id: string;
    network: string;
    status: string;
    scheduled_at: string;
    last_error: string;
    name: string;
    title: string;
  }[];

  return (
    <Shell user={user}>
      <h1 className="page-title mb-6">Calendrier</h1>
      <Panel title={`${rows.length} créneau(x)`}>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Aucun créneau.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {rows.map((row) => (
              <li key={row.id} className="py-3 text-sm">
                <p className="font-medium">
                  {row.scheduled_at} · {row.name}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  <span>{row.title}</span>
                  <NetworkChip network={row.network} />
                  <span className="text-[var(--muted)]">{labelStatus(row.status)}</span>
                </p>
                {row.last_error ? <p className="text-[var(--danger)]">{row.last_error}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
