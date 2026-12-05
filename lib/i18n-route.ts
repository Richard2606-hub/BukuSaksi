import { cookies } from "next/headers";
import { LOCALE_COOKIE, pickLocale, type Locale } from "./i18n";
import ms, { type Dict } from "./dictionaries/ms";
import en from "./dictionaries/en";
import zh from "./dictionaries/zh";

export const DICTIONARIES: Record<Locale, Dict> = { ms, en, zh };

// The screen language for route handlers. They can't use next/root-params,
// so they read the same cookie the proxy uses to pick the page language.
export async function routeT(): Promise<{ t: Dict; locale: Locale }> {
  const locale = pickLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  return { t: DICTIONARIES[locale], locale };
}
