import type { Metadata } from "next";
import Link from "next/link";
import { ModuleShell } from "@/app/module-shell";

export const metadata: Metadata = {
  title: "Dasar Privasi — Buku Saksi",
  description: "Data apa yang Buku Saksi simpan, kenapa, dan siapa yang memprosesnya.",
};

const UPDATED = "6 Disember 2026";
const CONTACT_URL = "https://github.com/Richard2606-hub/BukuSaksi/issues";

const h2 = "font-semibold mt-6 mb-2";
const list = "list-disc pl-5 text-[var(--text)] space-y-1";

export default function PrivacyPage() {
  return (
    <ModuleShell title="Dasar Privasi" path="/privacy">
      <p className="text-muted text-sm">Dikemas kini {UPDATED}.</p>
      <p className="text-[var(--text)] mt-3">
        Buku Saksi ialah buku bil dan hutang untuk kedai kecil. Kami simpan hanya apa yang perlu untuk
        merekod hutang dan menunjukkannya kepada pelanggan. Kami tidak menjual data, tidak memaparkan iklan
        dan tidak memasang penjejak analitik.
      </p>

      <h2 className={h2}>Data pemilik dan pembantu kedai</h2>
      <ul className={list}>
        <li>Alamat emel anda, untuk log masuk dan untuk mengenal pasti kedai yang anda miliki atau bantu.</li>
        <li>
          Jika anda log masuk dengan Google, kami menerima nama, emel dan gambar profil anda daripada Google.
          Buku Saksi hanya menggunakan emel anda. Kami tidak membaca Gmail, kenalan atau fail Google anda.
        </li>
        <li>Nama kedai, dan emel pembantu yang anda tambah. Pembantu menerima satu emel jemputan.</li>
        <li>Kiraan penggunaan harian ILMU bagi setiap kedai (bilangan foto, baris dan peringatan), untuk had harian.</li>
      </ul>

      <h2 className={h2}>Data pelanggan kedai</h2>
      <ul className={list}>
        <li>Nama panggilan dan nombor telefon yang pemilik kedai masukkan.</li>
        <li>Barang, harga, bayaran dan pengesahan atau pertikaian pelanggan.</li>
        <li>
          Pelanggan tidak perlu akaun. Mereka melihat rekod melalui pautan peribadi yang dihantar oleh pemilik
          melalui WhatsApp. Sesiapa yang memegang pautan itu boleh melihat rekod tersebut, jadi jangan kongsikannya.
        </li>
        <li>Kami tidak meminta nombor IC, butiran bank atau kata laluan, dan tidak membuat skor kredit.</li>
      </ul>

      <h2 className={h2}>Foto dan teks yang dibaca oleh AI</h2>
      <ul className={list}>
        <li>
          Foto pesanan, foto buku 555 dan baris yang ditaip dihantar kepada ILMU (model AI) untuk dibaca.
          Buku Saksi tidak menyimpan foto itu. Hanya barang dan jumlah yang pemilik semak dan simpan akan direkod.
        </li>
        <li>Draf peringatan WhatsApp juga dijana oleh ILMU. Pemilik sendiri yang menekan hantar di WhatsApp.</li>
      </ul>

      <h2 className={h2}>Siapa yang memproses data</h2>
      <ul className={list}>
        <li><b>Supabase</b>: pangkalan data dan log masuk.</li>
        <li><b>Vercel</b>: pelayan laman web.</li>
        <li><b>ILMU</b>: membaca foto dan teks, dan mendraf peringatan.</li>
        <li><b>Google</b>: hanya jika anda memilih log masuk dengan Google.</li>
        <li><b>WhatsApp</b>: mesej dihantar dari telefon pemilik sendiri. Buku Saksi tidak menghantar mesej.</li>
      </ul>

      <h2 className={h2}>Kuki dan storan pelayar</h2>
      <ul className={list}>
        <li>Kuki sesi log masuk, dan kuki yang mengingati kedai yang sedang anda guna.</li>
        <li>Pilihan tema terang atau gelap, disimpan dalam pelayar anda sahaja.</li>
      </ul>

      <h2 className={h2}>Berapa lama data disimpan</h2>
      <ul className={list}>
        <li>
          Catatan hutang dan bayaran tidak boleh disunting atau dipadam. Inilah yang menjadikan rekod itu saksi.
          Kesilapan dibetulkan dengan catatan pembetulan baharu, dan catatan asal kekal.
        </li>
        <li>Pemilik boleh memadam kedai yang masih kosong di halaman Akaun.</li>
        <li>Pemilik boleh membuang pembantu pada bila-bila masa. Pembantu itu terus hilang akses.</li>
      </ul>

      <h2 className={h2}>Hak anda dan hubungi kami</h2>
      <p className="text-[var(--text)]">
        Pelanggan yang mahu melihat, membetulkan atau mempertikaikan rekod boleh menghubungi kedai itu dahulu,
        atau menekan &quot;Tak betul&quot; apabila diminta mengesahkan sesuatu hutang. Untuk soalan lain tentang data anda, termasuk permintaan
        untuk memadam akaun log masuk, hubungi kami melalui{" "}
        <a className="mod-link underline" href={CONTACT_URL} rel="noopener noreferrer">halaman isu projek</a>.
      </p>

      <h2 className={h2}>In English</h2>
      <p className="text-muted text-sm">
        Buku Saksi stores owner and helper emails, shop names, and the customer nicknames, phone numbers and
        debt records that shop owners enter. Google sign-in is used only to confirm your email address; we do
        not access Gmail, contacts or Drive. Photos and typed lines are sent to the ILMU AI model to be read and
        are not stored. Data is processed by Supabase, Vercel and ILMU. We do not sell data, show ads or use
        analytics trackers. Ledger entries are append-only by design. Contact us through the project&apos;s{" "}
        <a className="mod-link underline" href={CONTACT_URL} rel="noopener noreferrer">issues page</a>.
      </p>

      <p className="mt-6"><Link href="/" className="mod-link text-sm underline">← Kembali</Link></p>
    </ModuleShell>
  );
}
