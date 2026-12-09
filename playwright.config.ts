import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { E2E_CRON_SECRET, E2E_PAYMENT_WEBHOOK_SECRET } from "./tests/e2e/helpers/payment-secrets";

const BASE_URL = "http://localhost:3000";
const CATALOG_MUTATING =
  /(cart-limits|admin-products|admin-catalog-text|admin-no-js|shop-pagination|admin-photos|admin-stock|stock-availability|cart-stock|stock-orders|admin-stock-overview|admin-dashboard-stock|delivery-slots|slot-capacity|delivery-fee|admin-delivery|order-cancel|order-cancel-race|wishlist-limits|reviews|offline-review-photos|reviews-moderation|reviews-no-js|reviews-limits|coupons-fee|admin-actions-replay)\.spec\.ts/;

// Use the same database and secret as local development when they exist. Existing variables
// win, so CI can set its own values.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
process.env.DATABASE_URL ??= "postgresql://flower:flower@localhost:5432/flower_store";
process.env.BETTER_AUTH_SECRET ??= "e2e-only-secret-not-for-production-0123456789";
// The store clock for delivery dates (specs/007-checkout research R2). Tests compute the expected
// dates with the same zone, so they pass at any time of day.
process.env.STORE_TIME_ZONE ??= "Asia/Riyadh";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Auth actions hash passwords and wait a constant minimum on purpose; allow for that.
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    // Entrances and transitions are skipped, so they neither slow tests nor make them flaky. A test
    // about motion itself opens its own context with `reducedMotion: "no-preference"`.
    reducedMotion: "reduce",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: CATALOG_MUTATING },
    // These specs change the catalog (temporary products, edited category and occasion text),
    // which other specs' shop listings would see, so they run after all others, one file at a
    // time (specs/006-shopping-cart T026, specs/008-admin-panel research R18).
    {
      name: "catalog-mutating",
      use: { ...devices["Desktop Chrome"] },
      testMatch: CATALOG_MUTATING,
      dependencies: ["chromium"],
      fullyParallel: false,
      // One worker: `fullyParallel: false` alone still runs separate files at once, and the
      // listing specs count every product (specs/010-product-extras shop-pagination).
      workers: 1,
    },
  ],
  webServer: {
    // The shop pages are prerendered from the database, so it is migrated and seeded before
    // the build (004 research R6, R10). Playwright starts this server before global setup.
    command: "npx prisma migrate deploy && npm run db:seed && npm run build && npm run start",
    url: BASE_URL,
    // If a dev server is already running, it is reused: start it with EMAIL_TRANSPORT=file.
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: BASE_URL,
      EMAIL_TRANSPORT: "file",
      EMAIL_FROM: "Zahra Flowers <no-reply@localhost>",
      STORE_TIME_ZONE: process.env.STORE_TIME_ZONE,
      // The fake payment gateway (specs/015-card-payments research R2): no network, signed events.
      PAYMENT_PROVIDER: "fake",
      PAYMENT_WEBHOOK_SECRET: E2E_PAYMENT_WEBHOOK_SECRET,
      CRON_SECRET: E2E_CRON_SECRET,
      // The stand-in Google (specs/021-google-login research R13): same callback, no network.
      GOOGLE_LOGIN: "fake",
    },
  },
});
