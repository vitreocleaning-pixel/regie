import Link from "next/link";
import { processQueueAction, toggleGlobalPauseAction } from "@/app/actions";
import { Panel, Shell } from "@/components/shell";
import { SubmitButton } from "@/components/submit-button";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { cloudinaryConfigured, readCloudinaryUsage } from "@/lib/cloudinary";
import { configuredNetworks } from "@/lib/connectors";
import { getDb } from "@/lib/db";
import { ollamaReady } from "@/lib/ollama";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ avis?: string }>;
}) {
  const user = await requireUser();
  const notice = (await searchParams).avis;
  const db = getDb();
  const scope = visibleClientFilter(user);
  const clients = db.prepare(`SELECT COUNT(*) AS count FROM clients WHERE ${scope.sql}`).get(...scope.params) as {
    count: number;
  };
  const pending = db
    .prepare(
      `SELECT COUNT(*) AS count FROM publications JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'en_validation' AND ${scope.sql}`,
    )
    .get(...scope.params) as { count: number };
  const scheduled = db
    .prepare(
      `SELECT COUNT(*) AS count FROM publications JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'programme' AND ${scope.sql}`,
    )
    .get(...scope.params) as { count: number };
  const failed = db
    .prepare(
      `SELECT COUNT(*) AS count FROM publications JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'echec' AND ${scope.sql}`,
    )
    .get(...scope.params) as { count: number };
  const published = db
    .prepare(
      `SELECT COUNT(*) AS count FROM publications JOIN clients ON clients.id = publications.client_id
       WHERE publications.status = 'publie' AND ${scope.sql}`,
    )
    .get(...scope.params) as { count: number };
  const connected = db
    .prepare(
      `SELECT COUNT(*) AS count FROM social_accounts JOIN clients ON clients.id = social_accounts.client_id
       WHERE social_accounts.status = 'connecte' AND ${scope.sql}`,
    )
    .get(...scope.params) as { count: number };
  const paused = db.prepare("SELECT value FROM settings WHERE key = 'automations_paused'").get() as { value: string };
  const apps = configuredNetworks();
  const ollama = await ollamaReady();
  const cloudinaryReady = cloudinaryConfigured();
  const cloudinaryUsage = user.role === "client" ? null : await readCloudinaryUsage();
  const recent = db
    .prepare(
      `SELECT clients.id, clients.name, clients.activity, clients.automation_suspended
       FROM clients WHERE ${scope.sql} ORDER BY clients.created_at DESC LIMIT 8`,
    )
    .all(...scope.params) as { id: string; name: string; activity: string; automation_suspended: number }[];

  return (
    <Shell user={user}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Tableau de bord</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
            Les publications restent bloquées tant qu&apos;un humain ne les a pas validées. Un réseau n&apos;est
            connecté qu&apos;après une autorisation OAuth confirmée par l&apos;API. La file est traitée chaque minute,
            et aussi à la demande.
          </p>
        </div>
        <div className="flex gap-3">
          {user.role !== "client" ? (
            <form action={processQueueAction}>
              <SubmitButton tone="solid">Traiter la file</SubmitButton>
            </form>
          ) : null}
          {user.role === "owner" ? (
            <form action={toggleGlobalPauseAction}>
              <button className="btn btn-outline" type="submit">
                {paused.value === "1" ? "Reprendre les automatisations" : "Suspendre les automatisations"}
              </button>
            </form>
          ) : null}
        </div>
      </div>

      {notice ? <p className="notice mb-6">{notice}</p> : null}

      <div className="mb-6">
        <Panel title="État actuel">
          <ul className="space-y-2 text-sm">
            <li>Pubnevo local : en service sur cette machine.</li>
            <li>Agents : {ollama ? "Ollama répond, la rédaction locale est disponible." : "Ollama ne répond pas. Relancez Ollama pour les agents."}</li>
            <li>
              Publication :{" "}
              {connected.count > 0
                ? "un réseau est connecté. Un envoi reste soumis à la validation humaine."
                : "bloquée. Aucun réseau n'est connecté, donc aucun envoi ne part."}
            </li>
            <li>
              Applications développeur :{" "}
              {apps.size > 0 ? `${apps.size} réseau(x) enregistré(s).` : "aucune. La connexion réelle attend ces identifiants."}
            </li>
            <li>
              Automatisations : {paused.value === "1" ? "suspendues." : "actives."}
            </li>
            <li>
              Cloudinary : {cloudinaryReady ? "identifiants présents dans l'environnement local." : "non configuré. Un média ne pourra pas être validé."}
            </li>
          </ul>
          <p className="mt-3 text-sm">
            <Link href="/mise-en-service">Voir le parcours de mise en service</Link>
            {" · "}
            <Link href="/clients">Ouvrir les clients</Link>
          </p>
        </Panel>
      </div>

      {cloudinaryUsage ? (
        <div className="mb-6">
          <Panel title="Consommation Cloudinary">
            {"error" in cloudinaryUsage ? (
              <p className="text-sm text-[var(--muted)]">{cloudinaryUsage.error}</p>
            ) : (
              <>
                <p className="text-sm">
                  Plan {cloudinaryUsage.plan} · {cloudinaryUsage.creditsUsed.toFixed(2)} / {cloudinaryUsage.creditsLimit} crédits
                  ({cloudinaryUsage.creditsPercent.toFixed(1)} %)
                </p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Dernière lecture API : {cloudinaryUsage.lastUpdated}. 1 crédit = 1 Go de stockage ou 1 Go de bande passante.
                </p>
                {cloudinaryUsage.alert ? (
                  <p className="mt-3 text-sm text-[var(--danger)]">
                    Alerte : la consommation atteint ou dépasse 80 % des crédits du plan.
                  </p>
                ) : null}
              </>
            )}
          </Panel>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 md:grid-cols-3 lg:grid-cols-6">
        {[
          ["Clients", clients.count],
          ["Réseaux connectés", connected.count],
          ["À valider", pending.count],
          ["Programmées", scheduled.count],
          ["Échecs", failed.count],
          ["Publiées", published.count],
        ].map(([label, value]) => (
          <div key={label} className="stat-card">
            <p className="text-sm text-[var(--muted)]">{label}</p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <Panel title="Clients récents">
        {recent.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Aucun client. <Link href="/clients/nouveau">Créer le premier espace</Link>.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {recent.map((client) => (
              <li key={client.id} className="flex items-center justify-between py-3">
                <div>
                  <Link href={`/clients/${client.id}`} className="font-medium">
                    {client.name}
                  </Link>
                  <p className="text-sm text-[var(--muted)]">{client.activity}</p>
                </div>
                <span className="text-sm text-[var(--muted)]">
                  {client.automation_suspended === 1 ? "Automatisations suspendues" : "Automatisations actives"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
