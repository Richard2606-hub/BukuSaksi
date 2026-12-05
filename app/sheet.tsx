"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useT } from "./i18n-provider";

// A bottom sheet on phones, a centred dialog on wider screens (plan F3: replaces
// window.prompt/alert). Native <dialog>: focus trap, Esc and the backdrop come free.
// The first element marked data-autofocus gets focus when it opens.
export function Sheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useT();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={onClose}
      // A click on the dialog itself (not its body) is a click on the backdrop.
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label={t.common.close} data-tip={t.common.close}>×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
