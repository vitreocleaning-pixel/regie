"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("pubnevo-theme", next);
  }

  return (
    <button className="icon-btn" type="button" onClick={toggle} aria-label="Changer le thème clair ou sombre">
      <Sun className="theme-icon-sun" size={18} strokeWidth={1.6} />
      <Moon className="theme-icon-moon" size={18} strokeWidth={1.6} />
    </button>
  );
}
