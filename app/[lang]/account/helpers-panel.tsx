"use client";

import { useCallback, useEffect, useState } from "react";
import { fmt } from "@/lib/i18n";
import { useT } from "@/app/i18n-provider";
import { LoadError } from "@/app/feedback";

interface Member { email: string; role: "owner" | "helper"; joined: boolean }
type Invite = "sent" | "has_account" | "rate_limited" | "failed";

// Who works in this shop. The owner can add up to the helper limit and remove helpers.
// Helpers record debts, bills and reminders; only the owner taps Dah bayar.
export default function HelpersPanel({ isOwner }: { isOwner: boolean }) {
  const { t } = useT();
  const a = t.account;
  const [members, setMembers] = useState<Member[] | null>(null);
  const [max, setMax] = useState(2);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<Invite | null>(null);
  // Remove asks once, in place (plan F3: no window.confirm).
  const [removing, setRemoving] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // A failed load says so, with a retry, instead of the panel silently missing (audit N17).
  const load = useCallback(() => {
    fetch("/api/shop/helpers")
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const json = await res.json();
        setMembers(json.members);
        setMax(json.max_helpers);
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  async function send(method: "POST" | "DELETE", target: string) {
    if (method === "POST" && !target.includes("@")) {
      setError(a.helperEmailInvalid);
      document.getElementById("helper-email")?.focus();
      return;
    }
    setBusy(true); setError(""); setInvite(null);
    const res = await fetch("/api/shop/helpers", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: target }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? t.common.errorRetry);
    if (method === "POST") {
      setEmail("");
      setInvite(["sent", "has_account", "rate_limited", "failed"].includes(json.invite) ? json.invite : json.invited ? "sent" : "failed");
    }
    load();
  }

  if (loadFailed && !members) {
    return <div className="mt-6 pt-4 border-t border-[var(--border)]"><LoadError message={a.helpersFailed} onRetry={load} /></div>;
  }
  if (!members) return null;
  const helpers = members.filter((m) => m.role === "helper");

  return (
    <div className="mt-6 pt-4 border-t border-[var(--border)]">
      <p className="text-sm text-muted mb-2">{fmt(a.helpers, { count: helpers.length, max })}</p>
      {helpers.length === 0 && <p className="text-sm text-muted">{a.noHelpers}</p>}
      <ul className="space-y-2">
        {helpers.map((m) => (
          <li key={m.email} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] p-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm">{m.email}</span>
              <span className="text-xs text-muted">{m.joined ? a.joined : a.notJoined}</span>
            </span>
            {isOwner && (removing === m.email ? (
              <span className="flex shrink-0 gap-2">
                <button
                  onClick={() => { setRemoving(null); send("DELETE", m.email); }}
                  disabled={busy}
                  className="btn btn-danger btn-inline text-sm"
                >
                  {a.removeConfirm}
                </button>
                <button onClick={() => setRemoving(null)} className="btn btn-quiet btn-inline text-sm">
                  {t.common.cancel}
                </button>
              </span>
            ) : (
              <button
                onClick={() => setRemoving(m.email)}
                disabled={busy}
                className="btn btn-danger btn-inline shrink-0 text-sm"
              >
                {a.remove}
              </button>
            ))}
          </li>
        ))}
      </ul>

      {isOwner && helpers.length < max && (
        <div className="mt-3">
          <label htmlFor="helper-email" className="text-sm text-[var(--text)]">{a.addHelper}</label>
          <div className="flex gap-2 mt-1">
            <input
              id="helper-email" type="email" autoComplete="off"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(""); }}
              onKeyDown={(e) => e.key === "Enter" && !busy && send("POST", email)}
              placeholder={a.helperPlaceholder}
              className="min-w-0 flex-1 rounded-xl border border-[var(--border)] p-2.5"
            />
            <button
              onClick={() => send("POST", email)}
              disabled={busy}
              className="btn btn-primary btn-inline shrink-0"
            >
              {a.add}
            </button>
          </div>
          <p className="text-xs text-muted mt-1">
            {a.helperNote}
          </p>
          {invite && (
            <p role="status" className={`text-xs mt-2 ${invite === "sent" || invite === "has_account" ? "mod-success-text" : "mod-warning-text"}`}>
              {{ sent: a.invited, has_account: a.inviteHasAccount, rate_limited: a.inviteRateLimited, failed: a.inviteFailed }[invite]}
            </p>
          )}
        </div>
      )}
      {error && <p role="alert" className="mod-error-text text-sm mt-2">{error}</p>}
    </div>
  );
}
