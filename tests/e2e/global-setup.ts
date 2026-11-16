import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";

/**
 * Applies committed migrations, loads the sample products (so a reused dev server has them
 * too; the seed is safe to repeat), and starts every run with an empty email outbox.
 */
export default function globalSetup(): void {
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: process.env });
  execSync("npm run db:seed", { stdio: "inherit", env: process.env });
  rmSync(join(process.cwd(), ".outbox"), { recursive: true, force: true });
}
