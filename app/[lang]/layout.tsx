import type { Metadata, Viewport } from "next";
import { LOCALES, HTML_LANG } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { I18nProvider } from "@/app/i18n-provider";
import "@/app/globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: { default: "Buku Saksi", template: "%s · Buku Saksi" }, description: t.meta.description };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Every page is prerendered once per language; proxy.ts picks which one to serve.
export async function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

// Applies the saved theme before first paint — no flash of the wrong theme.
const themeScript = `(function(){try{var t=localStorage.getItem('bs-theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { t, locale } = await getT();
  return (
    <html lang={HTML_LANG[locale]} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        <I18nProvider t={t} locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
