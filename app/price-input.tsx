"use client";

import { useState } from "react";
import { useT } from "./i18n-provider";

// Price field you can type into directly: shows the raw text while focused so a
// trailing "." survives, and the 2-decimal RM value otherwise. An empty price
// starts blank when focused, so there's no "0.00" to delete first.
export function PriceInput({ value, onChange, label, id, className = "rounded border border-[var(--border)] p-2 text-sm", autoFocus }: {
  value: number; onChange: (sen: number) => void; label?: string; id?: string; className?: string; autoFocus?: boolean;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id}
      aria-label={label ?? t.items.price}
      data-autofocus={autoFocus || undefined}
      type="text"
      inputMode="decimal"
      value={draft ?? (value / 100).toFixed(2)}
      onFocus={() => setDraft(value ? (value / 100).toFixed(2) : "")}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value;
        // Rejected keystrokes change nothing, so the saved price always matches what is shown.
        if (!/^\d{0,7}(\.\d{0,2})?$/.test(raw)) return;
        setDraft(raw);
        onChange(Math.round(parseFloat(raw) * 100) || 0);
      }}
      className={className}
    />
  );
}
