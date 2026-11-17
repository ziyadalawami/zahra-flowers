import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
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
