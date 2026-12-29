import { AppFrame } from "@/components/app-frame";
import type { SessionUser } from "@/lib/types";

export function Shell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return <AppFrame user={user}>{children}</AppFrame>;
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
