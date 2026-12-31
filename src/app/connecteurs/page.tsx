import { saveCloudinaryOptionAction, saveConnectorAction } from "@/app/actions";
import { NetworkChip } from "@/components/network-chip";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { cloudinaryConfigured, deleteCloudinaryAfterPublish, readCloudinaryUsage } from "@/lib/cloudinary";
import { configuredNetworks, redirectUri } from "@/lib/connectors";
import { getOrCreateJobKey } from "@/lib/jobs";
import { NETWORK_FACTS } from "@/lib/networks";
import { NETWORKS } from "@/lib/types";

export default async function ConnectorsPage() {
  const user = await requireUser();
  const configured = configuredNetworks();
  const jobKey = user.role === "owner" ? getOrCreateJobKey() : null;
  const cloudinaryReady = cloudinaryConfigured();
  const usage = user.role === "owner" ? await readCloudinaryUsage() : null;
  const deleteAfterPublish = deleteCloudinaryAfterPublish();

  return (
    <Shell user={user}>
      <h1 className="page-title mb-6">Connecteurs</h1>
      <p className="mb-4 text-sm">
        Le parcours complet est sur la page Mise en service. Ici, vous enregistrez seulement les applications
        développeur. Aucun mot de passe de réseau n&apos;est demandé. Les secrets Cloudinary restent dans .env.local.
      </p>
      <Panel title="État réel">
        <p className="mb-4 text-sm text-[var(--muted)]">
          Un connecteur n&apos;est capable de publier qu&apos;après enregistrement de l&apos;application, autorisation
          OAuth, et confirmation par l&apos;API. Aucun mot de passe de réseau n&apos;est demandé.
        </p>
        <ul className="space-y-4">
          {NETWORKS.map((network) => (
            <li key={network} className="border-b border-[var(--line)] pb-3">
              <p className="font-medium">
                <NetworkChip network={network} />
              </p>
              <p className="text-sm">{NETWORK_FACTS[network].cost}</p>
              <p className="text-sm text-[var(--muted)]">{NETWORK_FACTS[network].gate}</p>
              <p className="text-sm">
                Application : {configured.has(network) ? "enregistrée" : "absente"} · URI de retour : {redirectUri(network === "instagram" ? "facebook" : network)}
              </p>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="mt-4">
        <Panel title="Cloudinary">
          <p className="text-sm">
            Statut : {cloudinaryReady ? "configuré dans .env.local" : "non configuré"}. Cloudinary sert uniquement de
            stockage et de lien HTTPS. Aucune transformation n&apos;est demandée.
          </p>
          {usage && !("error" in usage) ? (
            <p className="mt-2 text-sm">
              Crédits : {usage.creditsUsed.toFixed(2)} / {usage.creditsLimit} ({usage.creditsPercent.toFixed(1)} %).
              {usage.alert ? " Alerte : 80 % atteints." : ""}
            </p>
          ) : null}
          {usage && "error" in usage ? <p className="mt-2 text-sm text-[var(--muted)]">{usage.error}</p> : null}
          {user.role === "owner" ? (
            <form action={saveCloudinaryOptionAction} className="mt-4 grid gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="deleteAfterPublish" value="1" defaultChecked={deleteAfterPublish} />
                Supprimer de Cloudinary après publication confirmée
              </label>
              <button className="btn btn-outline w-fit" type="submit">
                Enregistrer l&apos;option
              </button>
            </form>
          ) : null}
        </Panel>
      </div>

      {user.role === "owner" ? (
        <div className="mt-4 grid gap-4">
          <Panel title="Enregistrer une application développeur">
            <p className="mb-4 text-sm text-[var(--muted)]">
              Instagram utilise la même application Meta que Facebook. Le secret est chiffré et n&apos;est plus réaffiché.
              Vous pouvez aussi coller META_APP_ID et META_APP_SECRET dans .env.local.
            </p>
            <form action={saveConnectorAction} className="grid gap-3 md:grid-cols-2">
              <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="network" defaultValue="facebook">
                <option value="facebook">Facebook / Instagram</option>
                <option value="linkedin">LinkedIn</option>
                <option value="tiktok">TikTok</option>
              </select>
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="appId" placeholder="Identifiant d'application" required />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2 md:col-span-2" name="secret" type="password" placeholder="Secret d'application" required />
              <button className="btn btn-solid w-fit" type="submit">
                Enregistrer
              </button>
            </form>
          </Panel>
          <Panel title="Tâche automatique locale">
            <p className="text-sm text-[var(--muted)]">
              n8n ou une autre tâche locale peut appeler POST /api/jobs/process avec l&apos;en-tête x-pubnevo-job-key
              (l&apos;ancien en-tête x-regie-job-key reste accepté). Cette clé reste sur cette machine.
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
