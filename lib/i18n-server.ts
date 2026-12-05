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
