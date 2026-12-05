"use client";

import { useState } from "react";

// Price field you can type into directly: shows the raw text while focused so a
// trailing "." survives, and the 2-decimal RM value otherwise.
export function PriceInput({ value, onChange, label = "Harga seunit (RM)" }: {
  value: number; onChange: (sen: number) => void; label?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      type="text"
      inputMode="decimal"
      value={draft ?? (value / 100).toFixed(2)}
      onFocus={() => setDraft((value / 100).toFixed(2))}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value;
        // Rejected keystrokes change nothing, so the saved price always matches what is shown.
        if (!/^\d{0,7}(\.\d{0,2})?$/.test(raw)) return;
        setDraft(raw);
        onChange(Math.round(parseFloat(raw) * 100) || 0);
      }}
      className="rounded border border-[var(--border)] p-2 text-sm"
    />
  );
}
