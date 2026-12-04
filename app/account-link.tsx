"use client";

import Link from "next/link";

// Signed-in pill: shows the email prefix, links to the account page.
export default function AccountLink({ email }: { email: string }) {
  const name = email.split("@")[0];
  return (
    <Link
      href="/account"
      className="inline-flex items-center gap-2 rounded-full surface border px-4 py-2 text-sm font-semibold hover:hoverable transition"
      title={email}
    >
      <span>👤</span>
      <span className="max-w-32 truncate">{name}</span>
    </Link>
  );
}
