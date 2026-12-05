import type { Metadata } from "next";
import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "./i18n";
import type { Dict } from "./dictionaries/ms";
import { DICTIONARIES } from "./i18n-route";

// The page's language and its words, for Server Components. Client components use useT().
export async function getT(): Promise<{ t: Dict; locale: Locale }> {
  const locale = await lang();
  if (!isLocale(locale)) notFound();
  return { t: DICTIONARIES[locale], locale };
}

// A translated <title> per screen (audit F11, WCAG 2.4.2). Client pages can't export metadata,
// so their route gets a pass-through layout.tsx that exports this.
export function pageTitle(pick: (t: Dict) => string) {
  return async (): Promise<Metadata> => ({ title: pick((await getT()).t) });
}
