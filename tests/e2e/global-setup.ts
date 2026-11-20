import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

/** Stock given to every product at the start of a run (specs/011-product-inventory tasks T005). */
const E2E_STOCK = 500;

/**
 * Applies committed migrations, loads the sample products (so a reused dev server has them
 * too; the seed is safe to repeat), and starts every run with an empty email outbox.
 *
 * It also restocks every product. Checkout specs order the seeded products on every run, and the
 * seed never changes stock on existing rows, so without this they would run out over repeated
 * runs (specs/011-product-inventory tasks T005).
 */
export default async function globalSetup(): Promise<void> {
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: process.env });
  execSync("npm run db:seed", { stdio: "inherit", env: process.env });
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("update products set stock = $1", [E2E_STOCK]);
  } finally {
    await client.end();
  }
  rmSync(join(process.cwd(), ".outbox"), { recursive: true, force: true });
}
