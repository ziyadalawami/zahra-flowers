import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const BASE_URL = "http://localhost:3000";

// Use the same database and secret as local development when they exist. Existing variables
// win, so CI can set its own values.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
process.env.DATABASE_URL ??= "postgresql://flower:flower@localhost:5432/flower_store";
process.env.BETTER_AUTH_SECRET ??= "e2e-only-secret-not-for-production-0123456789";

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
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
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
      EMAIL_FROM: "Flower Store <no-reply@localhost>",
    },
  },
});
