import { saveConnectorAction } from "@/app/actions";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { configuredNetworks, redirectUri } from "@/lib/connectors";
import { getOrCreateJobKey } from "@/lib/jobs";
import { NETWORK_FACTS, NETWORK_LABELS } from "@/lib/networks";
import { NETWORKS } from "@/lib/types";

export default async function ConnectorsPage() {
  const user = await requireUser();
  const configured = configuredNetworks();
  const jobKey = user.role === "owner" ? getOrCreateJobKey() : null;

  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Connecteurs</h1>
      <p className="mb-4 text-sm">
        Le parcours complet est sur la page Mise en service. Ici, vous enregistrez seulement les applications
        développeur. Aucun mot de passe de réseau n&apos;est demandé.
      </p>
      <Panel title="État réel">
        <p className="mb-4 text-sm text-[var(--muted)]">
          Un connecteur n&apos;est capable de publier qu&apos;après enregistrement de l&apos;application, autorisation
          OAuth, et confirmation par l&apos;API. Aucun mot de passe de réseau n&apos;est demandé.
        </p>
        <ul className="space-y-4">
          {NETWORKS.map((network) => (
            <li key={network} className="border-b border-[var(--line)] pb-3">
              <p className="font-medium">{NETWORK_LABELS[network]}</p>
              <p className="text-sm">{NETWORK_FACTS[network].cost}</p>
              <p className="text-sm text-[var(--muted)]">{NETWORK_FACTS[network].gate}</p>
              <p className="text-sm">
                Application : {configured.has(network) ? "enregistrée" : "absente"} · URI de retour : {redirectUri(network === "instagram" ? "facebook" : network)}
              </p>
            </li>
          ))}
        </ul>
      </Panel>

      {user.role === "owner" ? (
        <div className="mt-4 grid gap-4">
          <Panel title="Enregistrer une application développeur">
            <p className="mb-4 text-sm text-[var(--muted)]">
              Instagram utilise la même application Meta que Facebook. Le secret est chiffré et n&apos;est plus réaffiché.
            </p>
            <form action={saveConnectorAction} className="grid gap-3 md:grid-cols-2">
              <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="network" defaultValue="facebook">
                <option value="facebook">Facebook / Instagram</option>
                <option value="youtube">YouTube</option>
                <option value="linkedin">LinkedIn</option>
                <option value="tiktok">TikTok</option>
              </select>
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="appId" placeholder="Identifiant d'application" required />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="secret" type="password" placeholder="Secret d'application" required />
              <button className="w-fit rounded-full bg-[var(--accent)] px-4 py-2 text-sm text-white" type="submit">
                Enregistrer
              </button>
            </form>
          </Panel>
          <Panel title="Tâche automatique locale">
            <p className="text-sm text-[var(--muted)]">
              n8n ou une autre tâche locale peut appeler POST /api/jobs/process avec l&apos;en-tête x-regie-job-key.
              Cette clé reste sur cette machine.
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm">Afficher la clé locale</summary>
              <p className="mt-2 break-all font-mono text-sm">{jobKey}</p>
            </details>
          </Panel>
        </div>
      ) : null}
    </Shell>
  );
}
