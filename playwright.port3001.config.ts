// TEMPORARY (specs/011-product-inventory T058): runs the e2e suite against a production server on
// port 3001, leaving the dev server on 3000 alone. Delete after the run.
import type { PlaywrightTestConfig } from "@playwright/test";
import base from "./playwright.config";

const URL = "http://localhost:3001";
const server = base.webServer as NonNullable<Exclude<PlaywrightTestConfig["webServer"], unknown[]>>;

const config: PlaywrightTestConfig = {
  ...base,
  use: { ...base.use, baseURL: URL },
  webServer: {
    ...server,
    command: "npx prisma migrate deploy && npm run db:seed && npm run build && npx next start -p 3001",
    url: URL,
    reuseExistingServer: false,
    env: { ...server.env, BETTER_AUTH_URL: URL },
  },
};

export default config;
