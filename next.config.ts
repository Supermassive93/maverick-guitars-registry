import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// ── Content Security Policy ────────────────────────────────────────────────
// Allow-list of everything the site legitimately loads:
//   Turnstile (bot check) · Supabase (API/auth) · imgbb (guitar + archive photos) · Buy Me a Coffee (button image)
// Vercel Analytics is served from our own origin (/_vercel/insights), so 'self' covers it.
// 'unsafe-inline' is needed for Next's inline bootstrap scripts and the inline styles used across the UI;
// a nonce-based policy would be stricter and is a possible later upgrade.
// New image host in the database (e.g. a new photo host)? Add it to img-src or those images will be blocked.
const SUPABASE = "https://rfsqnlxzgosbcmxpcvwl.supabase.co";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval' https://va.vercel-scripts.com" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://i.ibb.co https://cdn.buymeacoffee.com ${SUPABASE}`,
  "font-src 'self' data:",
  `connect-src 'self' ${SUPABASE} https://challenges.cloudflare.com${isDev ? " ws://localhost:* http://localhost:* https://va.vercel-scripts.com" : ""}`,
  "frame-src https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Enforced (verified clean on home, guitar, models, archive, support and login).
  // If a page ever breaks, temporarily rename this key to "Content-Security-Policy-Report-Only" to diagnose.
  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  experimental: {
    // Dev server only: ask Turbopack to keep its working set near this size (bytes) instead of growing
    // with every page compiled. Without it the dev server reaches well over 1 GB on this machine.
    ...(isDev ? { turbopackMemoryLimit: 600 * 1024 * 1024 } : {}),
  },
};

export default nextConfig;
