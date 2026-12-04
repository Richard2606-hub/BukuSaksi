"use client";

import { usePathname } from "next/navigation";

export default function ThemeToggle({ inline = false }: { inline?: boolean }) {
  const pathname = usePathname();
  if (!inline && pathname === "/") return null;

  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    try { localStorage.setItem("bs-theme", theme); } catch { /* Theme still applies for this visit. */ }
  }

  return (
    <button type="button" onClick={toggle} aria-label="Tukar tema cerah atau gelap"
      className={inline ? "ledger-theme" : "fixed top-3 right-3 z-50 w-10 h-10 rounded-full surface border flex items-center justify-center shadow hoverable"}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path className="theme-moon" d="M20.5 14A8.8 8.8 0 0 1 10 3a9 9 0 1 0 10.5 11z" />
        <g className="theme-sun"><circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/></g>
      </svg>
    </button>
  );
}

