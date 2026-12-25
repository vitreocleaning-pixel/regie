import { redirect } from "next/navigation";
import { setupAction } from "@/app/actions";
import { userCount } from "@/lib/auth";

export default function SetupPage() {
  if (userCount() > 0) redirect("/login");
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold">Créer le compte propriétaire</h1>
      <p className="mt-3 text-sm text-[var(--muted)]">
        Ce mot de passe protège Régie. Il ne s&apos;agit pas d&apos;un mot de passe de réseau social.
      </p>
      <form action={setupAction} className="mt-6 space-y-4">
        <label className="block text-sm">
          E-mail
          <input className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2" name="email" type="email" required />
        </label>
        <label className="block text-sm">
          Mot de passe, 10 caractères minimum
          <input className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2" name="password" type="password" minLength={10} required />
        </label>
        <button className="rounded-full bg-[var(--accent)] px-4 py-2 text-white" type="submit">
          Ouvrir Régie
        </button>
      </form>
    </main>
  );
}
