"use client";

import { logoutAction } from "@/app/actions";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import type { SessionUser } from "@/lib/types";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useState } from "react";

export function AppFrame({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggleCollapsed() {
    const next = document.documentElement.dataset.sidebar === "collapsed" ? "expanded" : "collapsed";
    document.documentElement.dataset.sidebar = next;
    localStorage.setItem("pubnevo-sidebar", next);
  }

  function setDrawer(open: boolean) {
    setDrawerOpen(open);
    document.documentElement.dataset.drawer = open ? "open" : "closed";
  }

  return (
    <div className="app-shell">
      {drawerOpen ? <button className="drawer-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setDrawer(false)} /> : null}
      <aside className="app-aside">
        <div className="brand-lockup">
          <span className="brand-mark">P</span>
          <div className="brand-copy">
            <p className="brand-name">{APP_NAME}</p>
            <p className="brand-tagline">{APP_TAGLINE}</p>
          </div>
          <button className="icon-btn mobile-only" type="button" onClick={() => setDrawer(false)} aria-label="Fermer le menu">
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
        <div className="aside-tools">
          <button className="icon-btn desktop-only" type="button" onClick={toggleCollapsed} aria-label="Réduire ou agrandir le menu">
            <PanelLeftClose className="sidebar-icon-collapse" size={18} strokeWidth={1.6} />
            <PanelLeftOpen className="sidebar-icon-expand" size={18} strokeWidth={1.6} />
          </button>
          <ThemeToggle />
        </div>
        <Nav onNavigate={() => setDrawer(false)} />
        <form action={logoutAction} className="aside-foot">
          <p className="aside-user">{user.email}</p>
          <button className="btn btn-ghost" type="submit">
            <LogOut size={16} strokeWidth={1.6} />
            <span className="btn-label">Quitter</span>
          </button>
        </form>
      </aside>
      <div className="app-stage">
        <div className="app-topbar">
          <button className="icon-btn" type="button" onClick={() => setDrawer(true)} aria-label="Ouvrir le menu">
            <Menu size={18} strokeWidth={1.6} />
          </button>
          <p className="brand-name">{APP_NAME}</p>
          <ThemeToggle />
        </div>
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}
