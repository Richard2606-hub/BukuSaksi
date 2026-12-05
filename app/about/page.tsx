import Image from "next/image";
import Link from "next/link";
import { ModuleShell } from "@/app/module-shell";
export default function AboutPage() {
  return (
    <ModuleShell title="Tentang Buku Saksi" path="/about">
      <div className="about-intro">
      <Image src="/ledger-555.webp" alt="" width={400} height={267} className="about-art" />
      <p className="text-[var(--text)]">
        Hutang dicatat, pelanggan jadi saksi. Buku Saksi ialah buku bil dan hutang untuk kedai runcit,
        warung dan penjual bebas. Foto pesanan jadi bil; buku 555 jadi rekod dalam talian; setiap hutang
        disahkan oleh pelanggan dan dimeterai dalam rantaian cincang (hash chain) yang tak boleh diubah diam-diam.
      </p>
      </div>

      <h2 className="font-semibold mt-6 mb-2">Lapisan integriti</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        <li>Tiap peristiwa ialah catatan baharu — tiada sunting atau padam, peringkat pangkalan data pun.</li>
        <li>Hash SHA-256 merangkai setiap catatan dengan yang sebelumnya (canonical JSON).</li>
        <li>Kod resit = 8 aksara pertama hash, disimpan pelanggan dalam WhatsApp sendiri.</li>
        <li>Semak mengira semula seluruh rantaian dalam pelayar dengan Web Crypto.</li>
      </ul>

      <h2 className="font-semibold mt-6 mb-2">Apa yang kita tidak tuntut</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        <li>&quot;Dah bayar&quot; ialah semakan pemilik sendiri di app bank — bukan pengesahan bank. Screenshot bukan bukti.</li>
        <li>Pengesahan membuktikan seseorang dengan mesej WhatsApp menekan — bukan siapa mereka.</li>
        <li>Rekod ini rekod bersama, bukan dokumen undang-undang.</li>
        <li>Tiada IC, tiada detail bank, tiada skor kredit. Buku Saksi tidak menilai pelanggan.</li>
      </ul>

      <h2 className="font-semibold mt-6 mb-2">Model ILMU</h2>
      <ul className="list-disc pl-5 text-[var(--text)] space-y-1">
        <li><b>ilmu-vision-v1.3</b> — baca foto buku 555 dan pesanan tulisan tangan.</li>
        <li><b>ilmu-mini-v3.3</b> — tukar baris santai kepada JSON.</li>
        <li><b>ilmu-v3.1</b> — draf peringatan sopan dalam BM, Inggeris atau Manglish.</li>
      </ul>
      <p className="text-muted mt-2 text-xs">Wang, jumlah dan hash dikira oleh kod biasa, bukan model. Pemilik menyemak setiap hasil AI sebelum disimpan.</p>
      <p className="mt-4 text-sm"><Link href="/privacy" className="mod-link underline">Dasar Privasi</Link></p>
    </ModuleShell>
  );
}
