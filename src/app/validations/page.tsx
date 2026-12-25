import { decidePublicationAction } from "@/app/actions";
import { Panel, Shell } from "@/components/shell";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { NETWORK_LABELS } from "@/lib/networks";
import type { Network } from "@/lib/types";

export default async function ValidationsPage() {
  const user = await requireUser();
  const scope = visibleClientFilter(user);
  const rows = getDb()
    .prepare(
      `SELECT publications.id, publications.network, publications.scheduled_at, contents.title, contents.body, clients.name
       FROM publications
       JOIN contents ON contents.id = publications.content_id
       JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'en_validation' AND ${scope.sql}
       ORDER BY publications.updated_at`,
    )
    .all(...scope.params) as {
    id: string;
    network: string;
    scheduled_at: string | null;
    title: string;
    body: string;
    name: string;
  }[];

  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Validations</h1>
      <Panel title={`${rows.length} publication(s) en attente`}>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Rien à valider.</p>
        ) : (
          <ul className="space-y-5">
            {rows.map((row) => (
              <li key={row.id} className="border-b border-[var(--line)] pb-4">
                <p className="font-medium">
                  {row.name} · {NETWORK_LABELS[row.network as Network] ?? row.network}
                </p>
                <p className="mt-1 text-sm">{row.title}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--muted)]">{row.body}</p>
                {user.role !== "client" ? (
                  <form action={decidePublicationAction} className="mt-3 flex flex-wrap gap-2">
                    <input type="hidden" name="publicationId" value={row.id} />
                    <input className="rounded-xl border border-[var(--line)] px-3 py-1 text-sm" name="comment" placeholder="Commentaire" />
                    <button className="rounded-full bg-[var(--accent)] px-3 py-1 text-sm text-white" name="decision" value="valide" type="submit">
                      Valider
                    </button>
                    <button className="rounded-full border border-[var(--line)] px-3 py-1 text-sm" name="decision" value="refuse" type="submit">
                      Refuser
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
