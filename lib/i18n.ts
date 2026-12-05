// Languages: Bahasa Malaysia, English (default), Simplified Chinese.
// URLs carry no language. proxy.ts reads the bs-lang cookie and rewrites
// /about to /en/about, so every page under app/[lang] is prerendered per language.
// No dictionaries here: this file is shared by proxy.ts and client components.

export const LOCALES = ["ms", "en", "zh"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "bs-lang";

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && (LOCALES as readonly string[]).includes(value);

// <html lang>, so :lang(zh) styles and screen readers pick the right language.
export const HTML_LANG: Record<Locale, string> = { ms: "ms", en: "en", zh: "zh-Hans" };
// Intl locale for dates and times.
export const INTL: Record<Locale, string> = { ms: "ms-MY", en: "en-MY", zh: "zh-MY" };
// Each language named in itself, for the switcher.
export const LANGUAGE_NAME: Record<Locale, string> = { ms: "BM", en: "EN", zh: "中文" };

// The saved choice, else English. No first-visit chooser and no guess from the phone's
// language: the owner's decision (plan §7.1, 6 Dec 2026).
export function pickLocale(cookie: string | undefined): Locale {
  return isLocale(cookie) ? cookie : DEFAULT_LOCALE;
}

// What the proxy does with a path:
// - "/en/about" (a language in the URL): remember en and redirect to the plain "/about";
// - anything else: serve it from the language tree, e.g. "/about" -> "/en/about".
export function routeLocale(
  pathname: string,
  cookie: string | undefined
): { redirect: string; locale: Locale } | { rewrite: string; locale: Locale } {
  const first = pathname.split("/")[1];
  if (isLocale(first)) return { redirect: pathname.slice(first.length + 1) || "/", locale: first };
  const locale = pickLocale(cookie);
  return { rewrite: `/${locale}${pathname === "/" ? "" : pathname}`, locale };
}

const CJK = /[㐀-鿿豈-﫿]/;
const LATIN = /[A-Za-z0-9]/;
// A space goes between Chinese and Latin text, never between two Chinese words (audit CZ8).
const gap = (a: string | undefined, b: string | undefined) =>
  a && b && ((CJK.test(a) && LATIN.test(b)) || (LATIN.test(a) && CJK.test(b))) ? " " : "";

// "Hai {name}" + { name: "Ali" } -> "Hai Ali". Unknown placeholders stay as they are.
// Chinese templates have no spaces around a name: "{name}你好" gives "阿明你好" and "Ali 你好".
export function fmt(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, key: string, at: number) => {
    if (!(key in vars)) return m;
    const value = String(vars[key]);
    return gap(text[at - 1], value[0]) + value + gap(value.at(-1), text[at + m.length]);
  });
}

// Lists and item lines: Chinese uses 、 and × (audit CZ9).
export const listJoin = (parts: string[], locale: Locale) => parts.join(locale === "zh" ? "、" : ", ");
export const itemsLine = (items: { name: string; qty: number }[], locale: Locale) =>
  listJoin(items.map((i) => `${i.name} ${locale === "zh" ? "×" : "x"}${i.qty}`), locale);

export function formatDate(date: string | Date, locale: Locale): string {
  return new Date(date).toLocaleDateString(INTL[locale], { dateStyle: "medium" });
}

export function formatTime(date: string | Date, locale: Locale): string {
  return new Date(date).toLocaleTimeString(INTL[locale], { hour: "2-digit", minute: "2-digit" });
}
