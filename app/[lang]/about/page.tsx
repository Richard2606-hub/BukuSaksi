import Image from "next/image";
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

      <h2 className="font-semibold mt-6 mb-2">{a.integrityTitle}</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        {a.integrity.map((line) => <li key={line}>{line}</li>)}
      </ul>

      <h2 className="font-semibold mt-6 mb-2">{a.claimsTitle}</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        {a.claims.map((line) => <li key={line}>{line}</li>)}
      </ul>

      <h2 className="font-semibold mt-6 mb-2">{a.modelsTitle}</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        <li><b>ilmu-vision-v1.3</b> — {a.models.vision}</li>
        <li><b>ilmu-mini-v3.3</b> — {a.models.mini}</li>
        <li><b>ilmu-v3.1</b> — {a.models.flagship}</li>
      </ul>
      <p className="text-muted mt-2 text-xs">{a.footnote}</p>
    </ModuleShell>
  );
}
