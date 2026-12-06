"use client";

import { senToDisplay } from "@/lib/totals";
import { fmt } from "@/lib/i18n";
import { HomeIcon } from "./home-icons";
import { PriceInput } from "./price-input";
import { useT } from "./i18n-provider";
import { LIMITS } from "@/lib/input-limits";

export interface Item { name: string; qty: number; price_sen: number }

// Editable items for Catat hutang and Bil Kilat (plan F15): a −/+ quantity stepper,
// a price field wide enough for RM100.00, and a remove button for a misread row.
export function ItemRows({ items, onChange }: { items: Item[]; onChange: (items: Item[]) => void }) {
  const { t } = useT();
  const update = (idx: number, patch: Partial<Item>) =>
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  return (
    <>
      {/* Visible column names, laid out like each row's numbers line (audit F14). The inputs keep their own labels. */}
      {items.length > 0 && (
        <div className="item-rows-head" aria-hidden="true">
          <span className="item-head-qty">{t.items.qty}</span>
          <span className="invisible">×</span>
          <span className="item-price">{t.items.price}</span>
          <span className="item-row-total">{t.common.total}</span>
        </div>
      )}
      <ul className="item-rows">
        {items.map((item, idx) => (
          <li key={idx} className="item-row">
            <input
              aria-label={t.items.name}
              placeholder={t.items.name}
              value={item.name}
              maxLength={LIMITS.itemName}
              onChange={(e) => update(idx, { name: e.target.value })}
            />
            <button
              type="button"
              className="icon-button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              aria-label={item.name.trim() ? fmt(t.items.remove, { name: item.name }) : t.items.removeRow}
            >
              <HomeIcon name="x" />
            </button>
            <div className="item-row-numbers">
              <div className="stepper" role="group" aria-label={t.items.qty}>
                {/* Named with the item, so "Tambah satu roti" isn't one of many identical buttons (audit N12). */}
                <button type="button" onClick={() => update(idx, { qty: item.qty - 1 })} disabled={item.qty <= 1} aria-label={fmt(t.items.less, { name: item.name }).trim()}>−</button>
                <input
                  type="number" inputMode="numeric" min={1} max={LIMITS.qty}
                  aria-label={t.items.qty}
                  value={item.qty}
                  onChange={(e) => update(idx, { qty: Math.min(LIMITS.qty, Math.max(1, parseInt(e.target.value, 10) || 1)) })}
                />
                <button type="button" onClick={() => update(idx, { qty: item.qty + 1 })} disabled={item.qty >= LIMITS.qty} aria-label={fmt(t.items.more, { name: item.name }).trim()}>+</button>
              </div>
              <span aria-hidden="true" className="text-muted">×</span>
              <PriceInput value={item.price_sen} onChange={(sen) => update(idx, { price_sen: sen })} className="item-price" />
              <span className="item-row-total">{senToDisplay(item.qty * item.price_sen)}</span>
            </div>
          </li>
        ))}
      </ul>
      {/* A typed line with one total leaves the other items unpriced; the customer sees them (audit F3). */}
      {items.some((i) => i.name.trim() && i.price_sen === 0) && (
        <p className="text-xs mod-warning-text mt-2">{t.items.zeroPrice}</p>
      )}
      <button type="button" className="mod-link text-sm font-semibold mt-1" onClick={() => onChange([...items, { name: "", qty: 1, price_sen: 0 }])}>
        {t.items.add}
      </button>
    </>
  );
}

// What's missing before items can be saved, or "" when they're fine.
export function itemsProblem(items: Item[], t: ReturnType<typeof useT>["t"]): string {
  if (!items.some((i) => i.name.trim())) return t.items.needOne;
  if (!items.some((i) => i.price_sen > 0)) return t.items.needPrice;
  return "";
}
