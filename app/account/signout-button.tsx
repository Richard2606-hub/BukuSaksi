"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/signin", { method: "DELETE" });
    router.push("/");
    router.refresh();
  }

  return (
    <button
      onClick={signOut}
      disabled={busy}
      className="mt-3 w-full rounded-xl border border-slate-300 bg-white py-2.5 font-medium hover:bg-slate-100 transition disabled:opacity-40"
    >
      Log keluar
    </button>
  );
}
