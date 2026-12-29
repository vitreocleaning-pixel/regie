import { redirect } from "next/navigation";
import { setupAction } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { userCount } from "@/lib/auth";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

export default function SetupPage() {
  if (userCount() > 0) redirect("/login");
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
      </aside>
      <div className="login-main">
        <div className="login-card">
          <div className="mb-4 flex justify-end">
            <ThemeToggle />
          </div>
          <h1 className="text-3xl font-semibold">Créer le compte propriétaire</h1>
          <p className="mt-3 text-sm text-[var(--muted)]">
            Ce mot de passe protège Pubnevo. Il ne s&apos;agit pas d&apos;un mot de passe de réseau social.
          </p>
          <form action={setupAction} className="mt-6 space-y-4">
            <label className="block text-sm">
              E-mail
              <input className="mt-1 w-full px-3 py-2" name="email" type="email" required />
            </label>
            <label className="block text-sm">
              Mot de passe, 10 caractères minimum
              <input className="mt-1 w-full px-3 py-2" name="password" type="password" minLength={10} required />
            </label>
            <button className="btn btn-solid" type="submit">
              Ouvrir Pubnevo
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
