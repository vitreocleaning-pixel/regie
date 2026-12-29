import { redirect } from "next/navigation";
import { loginAction } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { userCount } from "@/lib/auth";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  if (userCount() === 0) redirect("/setup");
  const params = await searchParams;
  return (
    <main className="login-shell">
      <aside className="login-aside">
        <div className="brand-lockup">
          <span className="brand-mark">P</span>
          <div>
            <p className="brand-name">{APP_NAME}</p>
            <p className="brand-tagline">{APP_TAGLINE}</p>
          </div>
        </div>
        <p className="mt-8 text-sm text-[var(--aside-muted)]">
          Préparer les contenus, les faire valider, puis suivre le calendrier. Aucun envoi sans accord.
        </p>
      </aside>
      <div className="login-main">
        <div className="login-card">
          <div className="mb-4 flex justify-end">
            <ThemeToggle />
          </div>
          <h1 className="text-3xl font-semibold">Connexion</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Utilisez le compte de cette machine. Aucun mot de passe de réseau social n&apos;est demandé ici.
          </p>
          {params.erreur ? <p className="mt-3 text-sm text-[var(--danger)]">Identifiants refusés.</p> : null}
          <form action={loginAction} className="mt-6 space-y-4">
            <label className="block text-sm">
              E-mail
              <input className="mt-1 w-full px-3 py-2" name="email" type="email" required />
            </label>
            <label className="block text-sm">
              Mot de passe
              <input className="mt-1 w-full px-3 py-2" name="password" type="password" required />
            </label>
            <button className="btn btn-solid" type="submit">
              Entrer
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
