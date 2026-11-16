import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Same as the project's playwright.config.ts, but against the production build served on
// port 3001 by serve3001.sh, so the user's dev server on port 3000 is left alone.
const ROOT = "E:/dev/flower-store";
for (const file of [`${ROOT}/.env.local`, `${ROOT}/.env`]) {
  if (existsSync(file)) process.loadEnvFile(file);
}
process.env.DATABASE_URL ??= "postgresql://flower:flower@localhost:5432/flower_store";
process.env.BETTER_AUTH_SECRET ??= "e2e-only-secret-not-for-production-0123456789";

export default defineConfig({
  testDir: `${ROOT}/tests/e2e`,
  globalSetup: `${ROOT}/tests/e2e/global-setup.ts`,
  outputDir: `${ROOT}/test-results`,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3001", trace: "off" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
