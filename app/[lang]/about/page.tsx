import Image from "next/image";
import Link from "next/link";
import { ModuleShell } from "@/app/module-shell";
import { getT, pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle((t) => t.nav.about);

export default async function AboutPage() {
  const { t } = await getT();
  const a = t.about;
  return (
    <ModuleShell title={t.home.aboutLink} path="/about">
      <div className="about-intro">
      <Image src="/ledger-555.webp" alt="" width={400} height={267} className="about-art" />
      <p className="text-[var(--text)]">{a.intro}</p>
      </div>

      <h2 className="font-semibold mt-6 mb-2">{a.claimsTitle}</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        {a.claims.map((line) => <li key={line}>{line}</li>)}
      </ul>

      {/* Hashes, Web Crypto and model names are for the curious, not the main text (audit N20). */}
      <details className="disclosure mt-8">
        <summary><h2 className="text-base font-bold">{t.common.technical}</h2></summary>
        <h3 className="font-semibold mt-4 mb-2">{a.integrityTitle}</h3>
        <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
          {a.integrity.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <h3 className="font-semibold mt-6 mb-2">{a.modelsTitle}</h3>
        <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
          <li><b>ilmu-vision-v1.3</b> — {a.models.vision}</li>
          <li><b>ilmu-mini-v3.3</b> — {a.models.mini}</li>
          <li><b>ilmu-v3.1</b> — {a.models.flagship}</li>
        </ul>
        <p className="text-muted mt-2 text-xs">{a.footnote}</p>
      </details>
      <p className="mt-4 text-sm"><Link href="/privacy" className="mod-link underline">{t.privacy.title}</Link></p>
    </ModuleShell>
  );
}
