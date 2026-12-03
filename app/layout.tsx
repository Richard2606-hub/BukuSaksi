import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Buku Saksi",
  description: "Hutang dicatat, pelanggan jadi saksi. Bill and credit book for kedai runcit and warung.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body className="antialiased">{children}</body>
    </html>
  );
}
