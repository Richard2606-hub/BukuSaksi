import Link from "next/link";
import { ModuleShell } from "@/app/module-shell";
import { fmt, formatDate } from "@/lib/i18n";
import { getT, pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle((t) => t.privacy.title);

const UPDATED = "2026-12-07T12:00:00"; // midday, so no time zone shows the day before
// Privacy requests (PDPA access, correction, deletion) go to a private inbox, not a public page.
const PRIVACY_EMAIL = "lrichardting@gmail.com";
const PROCESSORS = [
  ["Supabase", "supabase"], ["Vercel", "vercel"], ["ILMU", "ilmu"], ["Google", "google"], ["Cloudflare Turnstile", "cloudflare"], ["WhatsApp", "whatsapp"],
] as const;

const h2 = "font-semibold mt-6 mb-2";
const list = "list-disc pl-5 text-[var(--text)] space-y-1";

export default async function PrivacyPage() {
  const { t, locale } = await getT();
  const p = t.privacy;
  const [rightsBefore, rightsAfter] = fmt(p.rights, { no: t.customer.no }).split("{email}");
  const section = (title: string, items: readonly string[]) => (
    <>
      <h2 className={h2}>{title}</h2>
      <ul className={list}>{items.map((line) => <li key={line}>{line}</li>)}</ul>
    </>
  );
  return (
    <ModuleShell title={p.title} path="/privacy">
      <p className="text-muted text-sm">{fmt(p.updated, { date: formatDate(UPDATED, locale) })}</p>
      <p className="text-[var(--text)] mt-3">{p.intro}</p>
      {section(p.ownerTitle, p.owner)}
      {section(p.customerTitle, p.customer)}
      {section(p.aiTitle, p.ai)}
      <h2 className={h2}>{p.processorsTitle}</h2>
      <ul className={list}>
        {PROCESSORS.map(([name, key]) => <li key={key}><b>{name}</b>: {p.processors[key]}</li>)}
      </ul>
      {section(p.storageTitle, p.storage)}
      {section(p.placeTitle, p.place)}
      {section(p.securityTitle, p.security)}
      {section(p.retentionTitle, p.retention)}
      <h2 className={h2}>{p.rightsTitle}</h2>
      <p className="text-[var(--text)]">
        {rightsBefore}
        <a className="mod-link underline" href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>
        {rightsAfter}
      </p>
      <p className="mt-6"><Link href="/" className="mod-link text-sm underline">{t.common.back}</Link></p>
    </ModuleShell>
  );
}
