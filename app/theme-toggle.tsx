"use client";

import { useEffect, useState } from "react";

// Light/dark toggle. Choice persisted in localStorage; the inline script in layout
// applies [data-theme] before first paint so there is no flash on load.
export default function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "dark" : "light");
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("bs-theme", next);
    setTheme(next);
  }

  return (
    <button
      onClick={toggle}
      aria-label={theme === "dark" ? "Tukar ke mod cerah" : "Tukar ke mod gelap"}
      className="fixed top-3 right-3 z-50 w-10 h-10 rounded-full surface border flex items-center justify-center text-lg shadow hoverable transition"
    >
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}
