import Link from "next/link";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { labelStatus } from "@/lib/labels";

export default async function ClientsPage() {
  const user = await requireUser();
  const clients = (
    user.role === "client"
      ? getDb()
          .prepare(
            `SELECT clients.id, clients.name, clients.activity, clients.status
             FROM clients JOIN memberships ON memberships.client_id = clients.id
             WHERE memberships.user_id = ? ORDER BY clients.name`,
          )
          .all(user.id)
      : getDb().prepare("SELECT id, name, activity, status FROM clients ORDER BY name").all()
  ) as { id: string; name: string; activity: string; status: string }[];

  return (
    <Shell user={user}>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-3xl font-semibold">Clients</h1>
        {user.role !== "client" ? (
          <Link href="/clients/nouveau" className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm text-white">
            Nouveau client
          </Link>
        ) : null}
      </div>
      <Panel title={`${clients.length} espace(s)`}>
        {clients.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Aucun client enregistré.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {clients.map((client) => (
              <li key={client.id} className="py-3">
                <Link href={`/clients/${client.id}`} className="font-medium">
                  {client.name}
                </Link>
                <p className="text-sm text-[var(--muted)]">
                  {client.activity} · {labelStatus(client.status)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Shell>
  );
}
