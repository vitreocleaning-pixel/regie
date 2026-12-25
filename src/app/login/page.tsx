import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import { userCount } from "@/lib/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  if (userCount() === 0) redirect("/setup");
  const params = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold">Connexion à Régie</h1>
      <p className="mt-3 text-sm text-[var(--muted)]">
        Régie est le tableau de bord local pour gérer les clients, préparer les contenus et valider avant tout envoi.
        Utilisez le compte propriétaire de cette machine. Aucun mot de passe de réseau social n&apos;est demandé ici.
      </p>
      {params.erreur ? <p className="mt-3 text-sm text-[var(--danger)]">Identifiants refusés.</p> : null}
      <form action={loginAction} className="mt-6 space-y-4">
        <label className="block text-sm">
          E-mail
          <input className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2" name="email" type="email" required />
        </label>
        <label className="block text-sm">
          Mot de passe
          <input className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2" name="password" type="password" required />
        </label>
        <button className="rounded-full bg-[var(--accent)] px-4 py-2 text-white" type="submit">
          Entrer
        </button>
      </form>
    </main>
  );
}
