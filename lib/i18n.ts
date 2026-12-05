// Languages: Bahasa Malaysia (default), English, Simplified Chinese.
// URLs carry no language. proxy.ts reads the bs-lang cookie and rewrites
// /about to /ms/about, so every page under app/[lang] is prerendered per language.
// No dictionaries here: this file is shared by proxy.ts and client components.

export const LOCALES = ["ms", "en", "zh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ms";
export const LOCALE_COOKIE = "bs-lang";

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);

// <html lang>, so :lang(zh) styles and screen readers pick the right language.
export const HTML_LANG: Record<Locale, string> = { ms: "ms", en: "en", zh: "zh-Hans" };
// Intl locale for dates and times.
export const INTL: Record<Locale, string> = { ms: "ms-MY", en: "en-MY", zh: "zh-MY" };
// Each language named in itself, for the switcher.
export const LANGUAGE_NAME: Record<Locale, string> = { ms: "BM", en: "EN", zh: "中文" };

// shortcut: the cookie only, no Accept-Language guess. Turn on browser detection
// once every page is translated (plan M5); until then a Chinese phone would land on half-BM pages.
export function pickLocale(cookie: string | undefined): Locale {
  return isLocale(cookie) ? cookie : DEFAULT_LOCALE;
}

// What the proxy does with a path:
// - "/en/about" (a language in the URL): remember en and redirect to the plain "/about";
// - anything else: serve it from the language tree, e.g. "/about" -> "/ms/about".
export function routeLocale(
  pathname: string,
  cookie: string | undefined
): { redirect: string; locale: Locale } | { rewrite: string; locale: Locale } {
  const first = pathname.split("/")[1];
  if (isLocale(first)) return { redirect: pathname.slice(first.length + 1) || "/", locale: first };
  const locale = pickLocale(cookie);
  return { rewrite: `/${locale}${pathname === "/" ? "" : pathname}`, locale };
}

// "Hai {name}" + { name: "Ali" } -> "Hai Ali". Unknown placeholders stay as they are.
export function fmt(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, key: string) => (key in vars ? String(vars[key]) : m));
}

export function formatDate(date: string | Date, locale: Locale, style: "medium" | "long" = "medium"): string {
  return new Date(date).toLocaleDateString(INTL[locale], { dateStyle: style });
}

export function formatTime(date: string | Date, locale: Locale): string {
  return new Date(date).toLocaleTimeString(INTL[locale], { hour: "2-digit", minute: "2-digit" });
}
