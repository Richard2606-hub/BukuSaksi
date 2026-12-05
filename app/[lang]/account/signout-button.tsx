"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/app/i18n-provider";

export default function SignOutButton() {
  const { t } = useT();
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
      className="btn btn-secondary mt-3"
    >
      {t.account.signOut}
    </button>
  );
}
