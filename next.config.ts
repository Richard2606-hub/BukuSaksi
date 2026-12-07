import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Content Security Policy without nonces (node_modules/next/dist/docs/app/guides/content-security-policy.md):
// nonces would make every page dynamic, which Partial Prerendering can't do, so inline
// scripts stay allowed. Everything else is locked to this site: apart from Turnstile below, the pages load nothing from
// other origins (fonts are self-hosted, the DuitNow QR is a data: URL, photo previews are
// blob: URLs, ILMU is called from the server), and no page may be framed by another site,
// so a customer's confirm page can't be overlaid by a look-alike (clickjacking).
// The one outside origin is Cloudflare Turnstile, the bot check on the email sign-in form
// (app/[lang]/login/turnstile.tsx): its script and its framed check box.
const TURNSTILE = "https://challenges.cloudflare.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Older browsers that don't read frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites see only the origin, never a customer link's private token in the path.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The camera is opened through a file input (snap bill, import book), which this doesn't block.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  // WhatsApp and Google open by link or redirect, never as a popup that reports back.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
