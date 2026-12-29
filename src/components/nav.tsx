"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  Plug,
  Rocket,
  ScrollText,
  Users,
  UsersRound,
} from "lucide-react";

const GROUPS = [
  {
    label: "Pilotage",
    links: [
      ["/", "Tableau de bord", LayoutDashboard],
      ["/validations", "Validations", CheckSquare],
      ["/calendrier", "Calendrier", CalendarDays],
    ],
  },
  {
    label: "Clients",
    links: [
      ["/clients", "Clients", Users],
      ["/agents", "Agents", Bot],
    ],
  },
  {
    label: "Réglages",
    links: [
      ["/connecteurs", "Connecteurs", Plug],
      ["/mise-en-service", "Mise en service", Rocket],
      ["/equipe", "Équipe", UsersRound],
      ["/journal", "Journal", ScrollText],
    ],
  },
] as const;

export function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="nav-list">
      {GROUPS.map((group) => (
        <div key={group.label} className="nav-group">
          <p className="nav-label">{group.label}</p>
          {group.links.map(([href, label, Icon]) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={active ? "nav-link nav-link-active" : "nav-link"}
                onClick={onNavigate}
                title={label}
              >
                <Icon size={18} strokeWidth={1.6} />
                <span className="nav-text">{label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
