import { createClientAction } from "@/app/actions";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";

export default async function NewClientPage() {
  const user = await requireUser();
  return (
    <Shell user={user}>
      <h1 className="mb-6 text-3xl font-semibold">Nouveau client</h1>
      <Panel title="Espace client">
        <form action={createClientAction} className="grid gap-4">
          <label className="text-sm">
            Nom
            <input className="mt-1 w-full rounded-xl border border-[var(--line)] px-3 py-2" name="name" required />
          </label>
          <label className="text-sm">
            Activité
            <input className="mt-1 w-full rounded-xl border border-[var(--line)] px-3 py-2" name="activity" required />
          </label>
          <label className="text-sm">
            Cible
            <input className="mt-1 w-full rounded-xl border border-[var(--line)] px-3 py-2" name="audience" />
          </label>
          <label className="text-sm">
            Notes
            <textarea className="mt-1 w-full rounded-xl border border-[var(--line)] px-3 py-2" name="notes" rows={4} />
          </label>
          <button className="w-fit rounded-full bg-[var(--accent)] px-4 py-2 text-white" type="submit">
            Créer l&apos;espace
          </button>
        </form>
      </Panel>
    </Shell>
  );
}
