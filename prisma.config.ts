import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer loads env files by itself. Load the same files Next.js uses for local
// work (.env.local first, so it wins); on Vercel the variables are already in process.env.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

/**
 * Verified on install (research R13): Prisma 7.10 requires a driver adapter at runtime, so
 * `src/lib/db.ts` uses `@prisma/adapter-pg`. The connection URL lives here instead of in
 * `schema.prisma`, and is optional so `prisma generate` works without a database.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  // `npm run db:seed` loads the categories and sample products (004 research R10).
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Migrations need a direct connection: a hosted database's pooled address (Neon's
  // DATABASE_URL on Vercel) can't hold Prisma's migration lock, so use the unpooled one when set.
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? "" },
});
