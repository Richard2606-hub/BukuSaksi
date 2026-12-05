"use client";

import { senToDisplay } from "@/lib/totals";
import { ModuleShell } from "@/app/module-shell";
import { MessageLanguage, useMessageLang } from "@/app/message-language";
import { PriceInput } from "@/app/price-input";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useEffect, useState } from "react";

interface Parsed {
  customer: string;
  items: { name: string; qty: number; price_sen: number }[];
}

interface CatatItem {
  id: string;
  customer_nickname: string;
  amount_sen: number;
  items: { name: string; qty: number; price_sen: number }[];
  created_at: string;
  code: string;
  important: boolean;
  finished: boolean;
}

type FilterMode = "all" | "important" | "unfinished" | "finished";

export default function AddDebtPage() {
  const msgLang = useMessageLang();
  const [line, setLine] = useState("");
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [important, setImportant] = useState(false);
  const [finished, setFinished] = useState(false);
  const [source, setSource] = useState("");
  const [quota, setQuota] = useQuota("line");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [done, setDone] = useState<{ wa_link: string | null; confirm_url: string; view_url: string; code: string; amount: number; important: boolean; finished: boolean } | null>(null);
  const [debts, setDebts] = useState<CatatItem[]>([]);
  const [filter, setFilter] = useState<FilterMode>("all");

  useEffect(() => {
    fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "debt.list" }),
    })
      .then((r) => r.json())
      .then((d) => setDebts(d.debts ?? []))
      .catch(() => {});
  }, []);

  async function refreshDebts() {
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "debt.list" }),
    });
    if (res.ok) {
      const json = await res.json();
      setDebts(json.debts ?? []);
    }
  }

  async function parse() {
    if (!line.trim()) {
      setError("Tulis satu baris dahulu, cth: Ali 2 roti 8.50");
      document.getElementById("debt-line")?.focus();
      return;
    }
    setBusy(true); setError(""); setParsed(null); setDone(null);
    setImportant(false); setFinished(false);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line, mode: "debt" }),
      });
      const json = await res.json();
      setQuota(json.quota);
      if (!res.ok) throw new Error(json.error ?? "gagal");
      setParsed(json);
      setSource(json.source ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ralat");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!parsed) return;
    setBusy(true);
    const total = parsed.items.reduce((t, i) => t + i.qty * i.price_sen, 0);
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "debt.create",
        customer_nickname: parsed.customer,
        customer_phone: phone,
        items: parsed.items,
        total_sen: total,
        important,
        finished,
        msg_lang: msgLang.value,
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (res.ok) {
      setDone({
        wa_link: json.wa_link ?? null,
        confirm_url: json.confirm_url,
        view_url: json.view_url ?? "",
        code: json.code,
        amount: total,
        important: Boolean(json.flags?.important),
        finished: Boolean(json.flags?.finished),
      });
      setParsed(null); setLine(""); setPhone(""); setCopied(false);
      setImportant(false); setFinished(false);
      void refreshDebts();
    } else {
      setError(json.error ?? "gagal simpan");
    }
  }

  async function copyLink() {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(done.confirm_url);
      setCopied(true);
    } catch {
      // Clipboard unavailable (e.g. HTTP): select the visible link text instead.
    }
  }

  async function toggleFlag(id: string, field: "important" | "finished", value: boolean) {
    setDebts((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
    const res = await fetch("/api/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "entry.set_flags", entry_id: id, [field]: value }),
    });
    if (!res.ok) {
      void refreshDebts();
    }
  }

  function editItem(idx: number, field: "name" | "qty" | "price_sen", value: string) {
    if (!parsed) return;
    const items = [...parsed.items];
    if (field === "name") items[idx].name = value;
    if (field === "qty") items[idx].qty = Math.max(1, parseInt(value, 10) || 1);
    if (field === "price_sen") items[idx].price_sen = Math.max(0, Math.round(parseFloat(value) * 100) || 0);
    setParsed({ ...parsed, items });
  }

  const total = parsed?.items.reduce((t, i) => t + i.qty * i.price_sen, 0) ?? 0;

  const filteredDebts = debts.filter((d) => {
    if (filter === "important") return d.important;
    if (filter === "unfinished") return !d.finished;
    if (filter === "finished") return d.finished;
    return true;
  });

  return (
    <ModuleShell title="Catat hutang" path="/add-debt">

      <label htmlFor="debt-line" className="text-sm text-[var(--text)]">Tulis satu baris, macam buku 555:</label>
      <textarea id="debt-line"
        value={line}
        onChange={(e) => setLine(e.target.value)}
        rows={2}
        placeholder="cth: Ali 2 roti 1 milo 8.50"
        className="writing-field mt-1 w-full rounded-xl border border-[var(--border)] p-3 text-lg"
      />
      {debts.length === 0 && !parsed && !done && (
        <p className="text-xs text-muted mt-1">
          Buku Saksi pecahkan baris ini jadi item untuk anda semak. Selepas simpan, hantar kepada pelanggan di WhatsApp untuk disahkan.
        </p>
      )}
      <QuotaNote quota={quota} />
      <button
        onClick={parse}
        disabled={busy}
        className="mt-3 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40"
      >
        {busy && !parsed ? "Membaca…" : "Baca baris"}
      </button>

      {error && <p className="mt-3 mod-error-text text-sm">{error}</p>}

      {parsed && (
        <div className="mt-6 rounded-xl surface border p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm text-muted">Semak catatan</span>
            {source === "local" && <span className="text-xs hoverable rounded px-1.5 py-0.5">Bacaan asas (tanpa ILMU)</span>}
            {source === "ilmu" && <span className="text-xs mod-success mod-link rounded px-1.5 py-0.5">Dibaca oleh ILMU</span>}
          </div>
          <label htmlFor="debt-customer" className="block text-xs text-muted mb-1">Nama pelanggan</label>
          <input
            id="debt-customer"
            value={parsed.customer}
            onChange={(e) => setParsed({ ...parsed, customer: e.target.value })}
            className="w-full rounded-lg border border-[var(--border)] p-2 font-semibold"
          />
          <label htmlFor="debt-phone" className="block text-xs text-muted mt-3 mb-1">No. WhatsApp (pilihan)</label>
          <input
            id="debt-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] p-2 text-sm"
            placeholder="cth 0123456789"
            inputMode="tel"
            autoComplete="off"
          />
          <div className="item-grid item-labels" aria-hidden="true"><span>Item</span><span>Kuantiti</span><span>Harga seunit</span></div>
          <ul className="mt-3 space-y-2">
            {parsed.items.map((item, idx) => (
              <li key={idx} className="item-grid">
                <input aria-label="Nama item" value={item.name} onChange={(e) => editItem(idx, "name", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                <input aria-label="Kuantiti" type="number" min={1} value={item.qty} onChange={(e) => editItem(idx, "qty", e.target.value)} className="rounded border border-[var(--border)] p-2 text-sm" />
                <PriceInput value={item.price_sen} onChange={(sen) => editItem(idx, "price_sen", String(sen / 100))} />
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-2">
            <div>
              <p className="text-xs text-muted mb-1">Keutamaan:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={!important}
                  onClick={() => setImportant(false)}
                  className={`rounded-xl py-2 text-sm font-medium ${!important ? "mod-button" : "surface border"}`}
                >
                  Tidak penting
                </button>
                <button
                  type="button"
                  aria-pressed={important}
                  onClick={() => setImportant(true)}
                  className={`rounded-xl py-2 text-sm font-medium ${important ? "mod-button" : "surface border"}`}
                >
                  Penting
                </button>
              </div>
            </div>
            <div>
              <p className="text-xs text-muted mb-1">Status:</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={!finished}
                  onClick={() => setFinished(false)}
                  className={`rounded-xl py-2 text-sm font-medium ${!finished ? "mod-button" : "surface border"}`}
                >
                  Belum selesai
                </button>
                <button
                  type="button"
                  aria-pressed={finished}
                  onClick={() => setFinished(true)}
                  className={`rounded-xl py-2 text-sm font-medium ${finished ? "mod-button" : "surface border"}`}
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 flex justify-between font-bold">
            <span>Jumlah</span>
            <span>{senToDisplay(total)}</span>
          </div>
          <MessageLanguage {...msgLang} />
          <button onClick={save} disabled={busy} className="mt-4 w-full rounded-xl mod-button py-3 font-semibold disabled:opacity-40">
            {busy ? "Menyimpan…" : "Simpan & hantar untuk sah"}
          </button>
        </div>
      )}

      {done && (
        <div className="mt-6 rounded-xl mod-success border p-4">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold mod-success-text">Hutang dicatat</p>
            {done.important && <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">Penting</span>}
            <span className="text-xs surface border rounded px-1.5 py-0.5">
              {done.finished ? "Selesai" : "Belum selesai"}
            </span>
          </div>
          <p className="text-sm mod-success-text mt-1">Jumlah: {senToDisplay(done.amount)} · Kod resit: <span className="font-mono font-bold">{done.code}</span></p>
          {done.wa_link ? (
            <a href={done.wa_link} target="_blank" rel="noreferrer" className="mt-3 block text-center rounded-xl mod-button py-3 font-semibold">
              Hantar di WhatsApp
            </a>
          ) : (
            <div className="mt-3">
              <button onClick={copyLink} className="w-full rounded-xl mod-button py-3 font-semibold">
                {copied ? "Pautan disalin" : "Salin pautan pengesahan"}
              </button>
              <p className="text-xs text-muted mt-2 text-center">Tiada nombor WhatsApp — hantar pautan ini kepada pelanggan secara lain.</p>
            </div>
          )}
          <p className="text-xs text-muted mt-2 break-all">Pautan sah: {done.confirm_url}</p>
          {done.view_url && (
            <p className="text-xs text-muted mt-1 break-all">Pautan kekal pelanggan: {done.view_url}</p>
          )}
        </div>
      )}

      {debts.length > 0 && (
        <section className="mt-8">
          <h2 className="text-base font-bold mb-2">Hutang terkini</h2>
          <div className="grid grid-cols-4 gap-1.5 mb-3 text-xs">
            {(
              [
                ["all", `Semua (${debts.length})`],
                ["important", `Penting (${debts.filter((d) => d.important).length})`],
                ["unfinished", `Belum (${debts.filter((d) => !d.finished).length})`],
                ["finished", `Selesai (${debts.filter((d) => d.finished).length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={`rounded-lg py-1.5 px-1 font-medium ${filter === key ? "mod-button" : "surface border"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <ul className="space-y-3">
            {filteredDebts.map((d) => (
              <li key={d.id} className="rounded-xl surface border p-4">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                      <span>{d.customer_nickname}</span>
                      {d.important && (
                        <span className="text-xs mod-warning mod-warning-text rounded px-1.5 py-0.5">
                          Penting
                        </span>
                      )}
                      <span
                        className={`text-xs rounded px-1.5 py-0.5 ${
                          d.finished ? "mod-success mod-success-text" : "surface border"
                        }`}
                      >
                        {d.finished ? "Selesai" : "Belum selesai"}
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      {d.items.map((i) => `${i.name} x${i.qty}`).join(", ")} · <span className="font-mono">{d.code}</span>
                    </p>
                  </div>
                  <div className="font-bold whitespace-nowrap">{senToDisplay(d.amount_sen)}</div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    aria-pressed={d.important}
                    onClick={() => toggleFlag(d.id, "important", !d.important)}
                    className={`rounded-lg py-1.5 font-medium ${
                      d.important ? "mod-button" : "surface border"
                    }`}
                  >
                    {d.important ? "Penting (tukar)" : "Tandakan penting"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={d.finished}
                    onClick={() => toggleFlag(d.id, "finished", !d.finished)}
                    className={`rounded-lg py-1.5 font-medium ${
                      d.finished ? "mod-button" : "surface border"
                    }`}
                  >
                    {d.finished ? "Selesai (tukar)" : "Tandakan selesai"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {filteredDebts.length === 0 && (
            <p className="text-sm text-muted text-center py-4">Tiada catat dalam tapisan ini.</p>
          )}
        </section>
      )}
    </ModuleShell>
  );
}
