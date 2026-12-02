import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Basic browser protections on every response (specs/020-roles-security-hardening FR-034,
 * research R7): no framing by other sites, no content-type guessing, https only once a browser has
 * seen the live site, and no full URLs leaked to other sites. A script/style content security
 * policy is deliberately not set (clarification 2026-11-26). Card payments redirect to the
 * provider's own page, so nothing of ours is ever framed.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Browsers ignore this over plain http, so local development is unaffected.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    // AVIF first (about a fifth to a third smaller than WebP for our photos), WebP for browsers
    // without it (SEO and performance round 2026-12-02).
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  experimental: {
    // Turbopack's on-disk dev cache made first page loads take one to two minutes on a hard
    // disk: writing and compacting it competes with the compile for the same disk.
    turbopackFileSystemCacheForDev: false,
    // Product photos are posted to a Server Action: up to 10 MB plus the other form fields and
    // the multipart overhead (specs/008-admin-panel research R6).
    serverActions: { bodySizeLimit: "11mb" },
  },
  turbopack: {
    rules: {
      // Tailwind CSS v4 via its Turbopack loader (set up by create-next-app).
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
