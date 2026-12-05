import { lang } from "next/root-params";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "./i18n";
import ms, { type Dict } from "./dictionaries/ms";
import en from "./dictionaries/en";
import zh from "./dictionaries/zh";

export const DICTIONARIES: Record<Locale, Dict> = { ms, en, zh };

// The page's language and its words, for Server Components. Client components use useT().
export async function getT(): Promise<{ t: Dict; locale: Locale }> {
  const locale = await lang();
  if (!isLocale(locale)) notFound();
  return { t: DICTIONARIES[locale], locale };
}
