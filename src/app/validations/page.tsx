import { decidePublicationAction, scheduleWeekAction, submitWeekAction, validateWeekAction } from "@/app/actions";
import { NetworkChip } from "@/components/network-chip";
import { Panel, Shell } from "@/components/shell";
import { SubmitButton } from "@/components/submit-button";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";

export default async function ValidationsPage({
  searchParams,
}: {
  searchParams: Promise<{ avis?: string }>;
}) {
  const user = await requireUser();
  const notice = (await searchParams).avis;
  const scope = visibleClientFilter(user);
  const rows = getDb()
    .prepare(
      `SELECT publications.id, publications.network, publications.scheduled_at, publications.last_error, contents.title, contents.body, contents.media_id, clients.name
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
    last_error: string;
    title: string;
    body: string;
    media_id: string | null;
    name: string;
  }[];

  return (
    <Shell user={user}>
      <h1 className="page-title mb-6">Validations</h1>
      {notice ? <p className="notice mb-4">{notice}</p> : null}
      {user.role !== "client" ? (
        <Panel title="Les 7 prochains jours">
          <p className="mb-4 text-sm text-[var(--muted)]">
            Ces boutons traitent seulement les publications déjà datées. Valider n&apos;envoie rien. Programmer autorise
            l&apos;envoi à l&apos;heure prévue, si le réseau est vraiment connecté.
          </p>
          <div className="flex flex-wrap gap-2">
            <form action={submitWeekAction}>
              <SubmitButton>Soumettre les brouillons</SubmitButton>
            </form>
            <form action={validateWeekAction}>
              <SubmitButton tone="key">Valider la semaine</SubmitButton>
            </form>
            <form action={scheduleWeekAction}>
              <SubmitButton tone="key">Programmer les validées</SubmitButton>
            </form>
          </div>
        </Panel>
      ) : null}
      <div className="mt-4">
      <Panel title={`${rows.length} publication(s) en attente`}>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Rien à valider.</p>
        ) : (
          <ul className="space-y-5">
            {rows.map((row) => (
              <li key={row.id} className="border-b border-[var(--line)] pb-4">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span>{row.name}</span>
                  <NetworkChip network={row.network} />
                </p>
                <p className="mt-1 text-sm">{row.title}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--muted)]">{row.body}</p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {row.media_id ? "Un média local sera envoyé sur Cloudinary à la validation, sans transformation." : "Aucun fichier local."}
                </p>
                {row.last_error ? <p className="mt-2 text-sm text-[var(--danger)]">{row.last_error}</p> : null}
                {user.role !== "client" ? (
                  <form action={decidePublicationAction} className="mt-3 flex flex-wrap gap-2">
                    <input type="hidden" name="publicationId" value={row.id} />
                    <input className="rounded-xl border border-[var(--line)] px-3 py-1 text-sm" name="comment" placeholder="Commentaire" />
                    <SubmitButton tone="key" name="decision" value="valide" pendingLabel="Envoi Cloudinary…">
                      Valider
                    </SubmitButton>
                    <SubmitButton name="decision" value="refuse" pendingLabel="Refus en cours…">
                      Refuser
                    </SubmitButton>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      </div>
    </Shell>
  );
}
