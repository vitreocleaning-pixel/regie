import { Panel, Shell } from "@/components/shell";
import { requireUser, visibleClientFilter } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { labelAgent, labelStatus } from "@/lib/labels";

export default async function AgentsPage() {
  const user = await requireUser();
  const scope = visibleClientFilter(user);
  const runs = getDb()
    .prepare(
      `SELECT agent_runs.agent, agent_runs.status, agent_runs.detail, agent_runs.created_at, clients.name
       FROM agent_runs JOIN clients ON clients.id = agent_runs.client_id
       WHERE ${scope.sql}
       ORDER BY agent_runs.created_at DESC LIMIT 40`,
    )
    .all(...scope.params) as { agent: string; status: string; detail: string; created_at: string; name: string }[];

  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Agents</h1>
      <Panel title="Rôle réel">
        <ul className="space-y-2 text-sm">
          <li>Stratégie : appelle Ollama, de préférence qwen2.5:1.5b, et enregistre le texte obtenu.</li>
          <li>Création : crée un brouillon par réseau à partir d&apos;Ollama.</li>
          <li>Calendrier : propose un créneau par brouillon, sans répétition d&apos;heure.</li>
          <li>Préparation : enchaîne stratégie, création et calendrier, sans publier.</li>
          <li>Publication : n&apos;envoie que si la publication est validée, programmée, et que l&apos;API confirme un identifiant.</li>
          <li>Statistiques : lit l&apos;API seulement si le réseau est connecté. Sinon, aucun chiffre n&apos;est inventé.</li>
        </ul>
      </Panel>
      <div className="mt-4">
        <Panel title="Dernières exécutions">
          {runs.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Aucune exécution.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {runs.map((run, index) => (
                <li key={`${run.created_at}-${index}`}>
                  {run.created_at} · {run.name} · {labelAgent(run.agent)} · {labelStatus(run.status)} · {run.detail}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Shell>
  );
}
