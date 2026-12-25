import { Panel, Shell } from "@/components/shell";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { labelStatus } from "@/lib/labels";
import { NETWORK_LABELS } from "@/lib/networks";
import type { Network } from "@/lib/types";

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
      <h1 className="mb-6 text-3xl font-semibold">Calendrier</h1>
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
                <p>
                  {row.title} · {NETWORK_LABELS[row.network as Network] ?? row.network} · {labelStatus(row.status)}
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
