import { createTeamUserAction } from "@/app/actions";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { labelRole } from "@/lib/labels";

export default async function TeamPage() {
  const user = await requireUser();
  const users = (
    user.role === "client"
      ? [{ email: user.email, role: user.role, created_at: "" }]
      : getDb().prepare("SELECT email, role, created_at FROM users ORDER BY created_at").all()
  ) as { email: string; role: string; created_at: string }[];
  const clients = getDb().prepare("SELECT id, name FROM clients ORDER BY name").all() as { id: string; name: string }[];

  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Équipe</h1>
      <Panel title="Comptes">
        <ul className="space-y-2 text-sm">
          {users.map((row) => (
            <li key={row.email}>
              {row.email} · {labelRole(row.role)}
            </li>
          ))}
        </ul>
      </Panel>
      {user.role === "owner" ? (
        <div className="mt-4">
          <Panel title="Créer un accès">
            <form action={createTeamUserAction} className="grid gap-3 md:grid-cols-2">
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="email" type="email" placeholder="E-mail" required />
              <input className="rounded-xl border border-[var(--line)] px-3 py-2" name="password" type="password" placeholder="Mot de passe Régie, 10 caractères minimum" required minLength={10} />
              <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="role" defaultValue="operator">
                <option value="operator">Opérateur</option>
                <option value="client">Client</option>
              </select>
              <select className="rounded-xl border border-[var(--line)] px-3 py-2" name="clientId" defaultValue="">
                <option value="">Espace client, obligatoire pour un compte client</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
              <button className="w-fit rounded-full bg-[var(--accent)] px-4 py-2 text-sm text-white" type="submit">
                Créer le compte
              </button>
            </form>
          </Panel>
        </div>
      ) : null}
    </Shell>
  );
}
