import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

/*
 * Content-Security-Policy (enforcing).
 *
 * External origins actually used by the app (audited in src/):
 * - https://osszhang-backend.fly.dev — the API (lib/api-client/public-env.ts)
 * - https://open.er-api.com, https://api.binance.com — exchange rates
 *   (utils/exchange-rates.ts, fetch only)
 * Everything else is same-origin: Geist fonts are self-hosted via next/font,
 * there are no external images, analytics, iframes or embeds. Stripe
 * checkout/portal is a top-level navigation (window.location), which CSP
 * does not restrict. Attachment/export downloads use blob: URLs.
 *
 * 'unsafe-inline' is required for script-src and style-src: Next.js emits
 * inline bootstrap/RSC payload scripts, and React/Recharts/motion set inline
 * styles. Removing it would need nonce-based CSP via middleware, which
 * forces dynamic rendering on every page — not worth it for this app today.
 * Dev additionally needs 'unsafe-eval' (React Refresh) and websocket/localhost
 * connect-src (HMR + local backend on :8000).
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  [
    "connect-src 'self'",
    "https://osszhang-backend.fly.dev",
    "https://open.er-api.com",
    "https://api.binance.com",
    ...(isProduction ? [] : ["http://localhost:8000", "ws://localhost:*", "http://localhost:*"]),
  ].join(" "),
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isProduction ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), midi=(), " +
      "accelerometer=(), gyroscope=(), magnetometer=(), display-capture=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // HSTS only in production: sending it from a local dev/start server would
  // pin http://localhost to HTTPS in the developer's browser.
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
