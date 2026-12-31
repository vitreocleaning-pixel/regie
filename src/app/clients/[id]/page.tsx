import { notFound } from "next/navigation";
import {
  chooseFacebookPageAction,
  createContentAction,
  decidePublicationAction,
  prepareCampaignAction,
  disconnectNetworkAction,
  processQueueAction,
  requestConnectionAction,
  runAgentAction,
  schedulePublicationAction,
  submitPublicationAction,
  toggleClientAutomationAction,
  updateClientAction,
  uploadMediaAction,
} from "@/app/actions";
import { NetworkChip } from "@/components/network-chip";
import { Panel, Shell } from "@/components/shell";
import { SubmitButton } from "@/components/submit-button";
import { canAccessClient, requireUser } from "@/lib/auth";
import { usesExternalContent } from "@/lib/campaign";
import { getDb } from "@/lib/db";
import { labelStatus } from "@/lib/labels";
import { NETWORK_LABELS } from "@/lib/networks";
import { NETWORKS, type Network } from "@/lib/types";

export default async function ClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ avis?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const notice = (await searchParams).avis;
  if (!canAccessClient(user, id)) notFound();
  const db = getDb();
  const client = db
    .prepare("SELECT id, name, activity, audience, notes, automation_suspended FROM clients WHERE id = ?")
    .get(id) as
    | {
        id: string;
        name: string;
        activity: string;
        audience: string;
        notes: string;
        automation_suspended: number;
      }
    | undefined;
  if (!client) notFound();

  const accounts = db
    .prepare("SELECT network, status, display_name, last_error, pending_json FROM social_accounts WHERE client_id = ? ORDER BY network")
    .all(id) as { network: Network; status: string; display_name: string; last_error: string; pending_json: string }[];
  const strategy = db
    .prepare("SELECT body, source, created_at FROM strategies WHERE client_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(id) as { body: string; source: string; created_at: string } | undefined;
  const contents = db
    .prepare("SELECT id, network, title, body, status, media_url, created_at FROM contents WHERE client_id = ? ORDER BY created_at DESC")
    .all(id) as { id: string; network: string; title: string; body: string; status: string; media_url: string; created_at: string }[];
  const media = db
    .prepare(
      "SELECT id, original_name, mime, size, cloudinary_url, cloudinary_deleted_at FROM media_files WHERE client_id = ? ORDER BY created_at DESC",
    )
    .all(id) as {
    id: string;
    original_name: string;
    mime: string;
    size: number;
    cloudinary_url: string;
    cloudinary_deleted_at: string | null;
  }[];
  const publications = db
    .prepare(
      `SELECT publications.id, publications.network, publications.status, publications.scheduled_at, publications.last_error, publications.external_post_id, contents.title, contents.body, contents.media_id
       FROM publications JOIN contents ON contents.id = publications.content_id
       WHERE publications.client_id = ? ORDER BY publications.updated_at DESC`,
    )
    .all(id) as {
    id: string;
    network: string;
    status: string;
    scheduled_at: string | null;
    last_error: string;
    external_post_id: string;
    title: string;
    body: string;
    media_id: string | null;
  }[];
  const stats = db
    .prepare("SELECT body, source, created_at FROM stats_reports WHERE client_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(id) as { body: string; source: string; created_at: string } | undefined;
  const history = db
    .prepare("SELECT action, detail, created_at FROM audit_log WHERE client_id = ? ORDER BY created_at DESC LIMIT 16")
    .all(id) as { action: string; detail: string; created_at: string }[];

  const externalContent = usesExternalContent(client.name, client.activity);
  const facebookPending = accounts.find((account) => account.network === "facebook" && account.status === "choix_page");
  const pendingPages = facebookPending?.pending_json
    ? (JSON.parse(facebookPending.pending_json) as { id: string; name: string }[])
    : [];

  return (
    <Shell user={user}>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">{client.name}</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{client.activity}</p>
        </div>
        {user.role !== "client" ? (
          <div className="flex flex-wrap gap-2">
            {externalContent ? null : (
              <form action={prepareCampaignAction}>
                <input type="hidden" name="clientId" value={client.id} />
                <button className="btn btn-solid" type="submit">
                  Préparer 90 jours
                </button>
              </form>
            )}
            <form action={toggleClientAutomationAction}>
              <input type="hidden" name="clientId" value={client.id} />
              <button className="btn btn-outline" type="submit">
                {client.automation_suspended === 1 ? "Reprendre les automatisations" : "Suspendre les automatisations"}
              </button>
            </form>
          </div>
        ) : null}
      </div>
      {notice ? <p className="notice mb-4">{notice}</p> : null}

      <div className="grid gap-4">
        {user.role !== "client" ? (
          <Panel title="Actions">
            {externalContent ? (
              <p className="mb-4 text-sm text-[var(--muted)]">
                Le contenu est préparé en dehors de Pubnevo. Aucune stratégie, aucun texte et aucun visuel ne sont rédigés ici.
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {externalContent ? null : (
                <form action={runAgentAction}>
                  <input type="hidden" name="clientId" value={client.id} />
                  <input type="hidden" name="agent" value="preparation" />
                  <SubmitButton tone="solid">Préparer le client</SubmitButton>
                </form>
              )}
              {(externalContent ? ["calendrier", "statistiques"] : ["strategie", "creation", "calendrier", "statistiques"]).map((agent) => (
                <form key={agent} action={runAgentAction}>
                  <input type="hidden" name="clientId" value={client.id} />
                  <input type="hidden" name="agent" value={agent} />
                  <SubmitButton>
                    {agent === "strategie"
                      ? "Écrire la stratégie"
                      : agent === "creation"
                        ? "Créer les brouillons"
                        : agent === "calendrier"
                          ? "Placer au calendrier"
                          : "Lire les statistiques"}
                  </SubmitButton>
                </form>
              ))}
            </div>
            <p className="mt-3 text-sm text-[var(--muted)]">
              Le calendrier place les brouillons sans créneau. Les statistiques n&apos;affichent un chiffre que si le réseau est connecté. Aucun bouton n&apos;envoie de publication.
            </p>
            {externalContent ? null : (
              <p className="mt-3 text-sm text-[var(--muted)]">
                La préparation enchaîne stratégie, création et calendrier. Rien n&apos;est publié sans validation.
              </p>
            )}
          </Panel>
        ) : null}

        <Panel title="Fiche">
          {user.role !== "client" ? (
            <form action={updateClientAction} className="grid gap-3 md:grid-cols-2">
              <input type="hidden" name="clientId" value={client.id} />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="name" defaultValue={client.name} required />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="activity" defaultValue={client.activity} required />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="audience" defaultValue={client.audience} placeholder="Cible" />
              <textarea className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="notes" defaultValue={client.notes} rows={3} />
              <button className="btn btn-outline w-fit" type="submit">
                Enregistrer la fiche
              </button>
            </form>
          ) : (
            <>
              <p className="text-sm">Cible : {client.audience || "non renseignée"}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--muted)]">{client.notes || "Aucune note."}</p>
            </>
          )}
        </Panel>

        <Panel title="Réseaux">
          <ul className="space-y-3">
            {accounts.map((account) => (
              <li key={account.network} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
                <div>
                  <p className="font-medium">
                    <NetworkChip network={account.network} />
                  </p>
                  <p className="text-sm text-[var(--muted)]">
                    {labelStatus(account.status)}
                    {account.display_name ? ` · ${account.display_name}` : ""}
                  </p>
                  {account.last_error ? <p className="text-sm text-[var(--danger)]">{account.last_error}</p> : null}
                </div>
                {user.role !== "client" ? (
                  <div className="flex gap-2">
                    <form action={requestConnectionAction}>
                      <input type="hidden" name="clientId" value={client.id} />
                      <input type="hidden" name="network" value={account.network} />
                      <button className="btn btn-outline" type="submit">
                        Connecter
                      </button>
                    </form>
                    {account.status === "connecte" ? (
                      <form action={disconnectNetworkAction}>
                        <input type="hidden" name="clientId" value={client.id} />
                        <input type="hidden" name="network" value={account.network} />
                        <button className="btn btn-outline" type="submit">
                          Déconnecter
                        </button>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {pendingPages.length > 1 ? (
            <form action={chooseFacebookPageAction} className="mt-4 flex flex-wrap gap-2">
              <input type="hidden" name="clientId" value={client.id} />
              <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="pageId">
                {pendingPages.map((page) => (
                  <option key={page.id} value={page.id}>
                    {page.name}
                  </option>
                ))}
              </select>
              <button className="btn btn-solid" type="submit">
                Confirmer la Page
              </button>
            </form>
          ) : null}
        </Panel>

        <Panel title="Stratégie">
          {strategy ? (
            <>
              <p className="whitespace-pre-wrap text-sm">{strategy.body}</p>
              <p className="mt-2 text-xs text-[var(--muted)]">
                Source {strategy.source} · {strategy.created_at}
              </p>
            </>
          ) : (
            <p className="text-sm text-[var(--muted)]">Aucune stratégie enregistrée.</p>
          )}
        </Panel>

        <Panel title="Médias">
          {user.role !== "client" ? (
            <form action={uploadMediaAction} className="mb-4 flex flex-wrap gap-2">
              <input type="hidden" name="clientId" value={client.id} />
              <input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" required />
              <button className="btn btn-outline" type="submit">
                Ajouter le fichier
              </button>
            </form>
          ) : null}
          {media.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Aucun fichier. Les fichiers restent locaux jusqu&apos;à la validation. Photo : 10 Mo max. Vidéo : 100 Mo max, limites du plan gratuit Cloudinary.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {media.map((file) => (
                <li key={file.id}>
                  <a href={`/api/media/${file.id}`}>{file.original_name}</a> · {file.mime} · {file.size} octets · {file.id}
                  {file.cloudinary_url && !file.cloudinary_deleted_at ? " · URL Cloudinary enregistrée" : ""}
                  {file.cloudinary_deleted_at ? " · retiré de Cloudinary" : ""}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Contenus">
          <form action={createContentAction} className="mb-4 grid gap-3 md:grid-cols-2">
            <input type="hidden" name="clientId" value={client.id} />
            <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="network" defaultValue="facebook">
              {NETWORKS.map((network) => (
                <option key={network} value={network}>
                  {NETWORK_LABELS[network]}
                </option>
              ))}
            </select>
            <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="title" placeholder="Titre" required />
            <textarea className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="body" placeholder="Texte" required />
            <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="hashtags" placeholder="Hashtags" />
            <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="mediaId" defaultValue="">
              <option value="">Aucun fichier local</option>
              {media.map((file) => (
                <option key={file.id} value={file.id}>
                  {file.original_name}
                </option>
              ))}
            </select>
            <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="instagramFormat" defaultValue="photo">
              <option value="photo">Instagram : photo</option>
              <option value="reel">Instagram : Reel</option>
              <option value="story">Instagram : story</option>
            </select>
            <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="scheduledAt" type="datetime-local" />
            <input className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="mediaUrl" placeholder="URL HTTPS déjà publique, facultative si un fichier local est choisi" />
            <button className="btn btn-solid w-fit" type="submit">
              Enregistrer le brouillon
            </button>
          </form>
          {contents.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Aucun contenu.</p>
          ) : (
            <>
            <p className="mb-3 text-sm text-[var(--muted)]">{contents.length} contenu(s). Les 8 plus récents sont affichés.</p>
            <ul className="space-y-3 text-sm">
              {contents.slice(0, 8).map((content) => (
                <li key={content.id} className="border-b border-[var(--line)] pb-3">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span>{content.title}</span>
                    <NetworkChip network={content.network} />
                    <span>{labelStatus(content.status)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--muted)]">{content.body}</p>
                </li>
              ))}
            </ul>
            </>
          )}
        </Panel>

        <Panel title="Publications et calendrier">
          {publications.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              {externalContent
                ? "Aucune publication. Le contenu déjà préparé peut être enregistré ici, sans envoi automatique."
                : "Aucune publication. Le bouton Préparer 90 jours crée des brouillons, sans envoi."}
            </p>
          ) : (
            <>
            <p className="mb-3 text-sm text-[var(--muted)]">
              {publications.length} publication(s), la plus récemment modifiée en premier. Tout le parcours se fait ici :
              Soumettre, Valider, Programmer, puis Publier maintenant. Rien n&apos;est envoyé sans ces clics, et seulement si le réseau est connecté.
            </p>
            <ul className="space-y-4">
              {publications.map((publication) => (
                <li key={publication.id} className="border-b border-[var(--line)] pb-4 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span>{publication.title}</span>
                    <NetworkChip network={publication.network} />
                    <span>{labelStatus(publication.status)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--muted)]">{publication.body}</p>
                  {publication.media_id ? (
                    // Aperçu local authentifié : le fichier n'est pas une image distante optimisable.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/media/${publication.media_id}`}
                      alt=""
                      className="mt-2 max-h-48 rounded-xl border border-[var(--line)] object-contain"
                    />
                  ) : null}
                  <p className="mt-2 text-[var(--muted)]">
                    {publication.scheduled_at ?? "sans créneau"}
                    {publication.external_post_id ? ` · ${publication.external_post_id}` : ""}
                  </p>
                  {publication.last_error ? <p className="text-[var(--danger)]">{publication.last_error}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {publication.status === "brouillon" || publication.status === "refuse" || publication.status === "echec" ? (
                      <form action={submitPublicationAction}>
                        <input type="hidden" name="publicationId" value={publication.id} />
                        <button className="btn btn-outline" type="submit">
                          Soumettre
                        </button>
                      </form>
                    ) : null}
                    {publication.status === "en_validation" && user.role !== "client" ? (
                      <form action={decidePublicationAction} className="flex flex-wrap gap-2">
                        <input type="hidden" name="publicationId" value={publication.id} />
                        <SubmitButton tone="key" name="decision" value="valide" pendingLabel="Envoi Cloudinary…">
                          Valider
                        </SubmitButton>
                        <SubmitButton name="decision" value="refuse" pendingLabel="Refus en cours…">
                          Refuser
                        </SubmitButton>
                      </form>
                    ) : null}
                    {publication.status === "valide" && user.role !== "client" ? (
                      <form action={schedulePublicationAction}>
                        <input type="hidden" name="publicationId" value={publication.id} />
                        <SubmitButton tone="key" pendingLabel="Programmation…">
                          Programmer
                        </SubmitButton>
                      </form>
                    ) : null}
                    {publication.status === "programme" && user.role !== "client" ? (
                      <form action={processQueueAction}>
                        <input type="hidden" name="returnTo" value={`/clients/${client.id}`} />
                        <SubmitButton tone="solid" pendingLabel="Publication en cours…">
                          Publier maintenant
                        </SubmitButton>
                      </form>
                    ) : null}
                    {publication.status === "envoi" ? (
                      <p className="mt-2 text-sm text-[var(--muted)]">Envoi en cours. Ne cliquez pas une seconde fois.</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </Panel>

        <Panel title="Statistiques">
          <p className="whitespace-pre-wrap text-sm">{stats?.body ?? "Aucun rapport. Aucun chiffre n'est affiché sans source."}</p>
          {stats ? <p className="mt-2 text-xs text-[var(--muted)]">Source {stats.source}</p> : null}
        </Panel>

        <Panel title="Historique">
          {history.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Aucune action.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {history.map((entry, index) => (
                <li key={`${entry.created_at}-${index}`}>
                  {entry.created_at} · {entry.action} · {entry.detail}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Shell>
  );
}
