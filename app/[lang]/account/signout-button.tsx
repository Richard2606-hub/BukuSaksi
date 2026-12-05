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
      className="mt-3 w-full rounded-xl mod-outline py-2.5 font-medium  transition disabled:opacity-40"
    >
      {t.account.signOut}
    </button>
  );
}
