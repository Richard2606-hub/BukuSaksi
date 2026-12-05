"use client";

import { useState } from "react";

// Price field you can type into directly: shows the raw text while focused so a
// trailing "." survives, and the 2-decimal RM value otherwise.
export function PriceInput({ value, onChange }: {
  value: number; onChange: (sen: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label="Harga seunit (RM)"
      type="text"
      inputMode="decimal"
      value={draft ?? (value / 100).toFixed(2)}
      onFocus={() => setDraft((value / 100).toFixed(2))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value;
        if (/^\d{0,7}(\.\d{0,2})?$/.test(raw)) setDraft(raw);
        const sen = Math.max(0, Math.round(parseFloat(raw) * 100) || 0);
        onChange(sen);
      }}
      className="rounded border border-[var(--border)] p-2 text-sm"
    />
  );
}
