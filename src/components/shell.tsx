import Link from "next/link";
import { logoutAction } from "@/app/actions";
import type { SessionUser } from "@/lib/types";

const LINKS = [
  ["/", "Tableau de bord"],
  ["/clients", "Clients"],
  ["/validations", "Validations"],
  ["/calendrier", "Calendrier"],
  ["/agents", "Agents"],
  ["/connecteurs", "Connecteurs"],
  ["/mise-en-service", "Mise en service"],
  ["/equipe", "Équipe"],
  ["/journal", "Journal"],
] as const;

export function Shell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Régie</p>
            <p className="text-lg font-semibold">Pilotage des réseaux</p>
          </div>
          <nav className="flex flex-wrap gap-3 text-sm">
            {LINKS.map(([href, label]) => (
              <Link key={href} href={href} className="rounded-full px-3 py-1 hover:bg-[var(--accent-soft)]">
                {label}
              </Link>
            ))}
          </nav>
          <form action={logoutAction}>
            <button className="text-sm text-[var(--muted)]" type="submit">
              {user.email} · Quitter
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-5">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
