import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Suspense } from "react";
import ThemeToggle from "./theme-toggle";

export const metadata: Metadata = {
  title: "Buku Saksi",
  description: "Hutang dicatat, pelanggan jadi saksi. Bill and credit book for kedai runcit and warung.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Applies the saved theme before first paint — no flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('bs-theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <Suspense fallback={null}><ThemeToggle /></Suspense>
        {children}
      </body>
    </html>
  );
}
