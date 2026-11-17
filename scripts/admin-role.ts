import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";

/**
 * Gives or removes the admin role (specs/008-admin-panel FR-005, research R3,
 * contracts/routes.md "Operator script"):
 *
 *   npm run admin:grant  -- owner@example.com
 *   npm run admin:revoke -- owner@example.com
 *
 * Only an existing account with a verified email can become an admin. Running it again changes
 * nothing. It never reads, creates or prints a password, and prints only the outcome and the
 * user id. Deployments don't run it: the operator runs it with `DATABASE_URL` pointing at the
 * database, like the seed. It runs outside Next.js, so it builds its own Prisma client instead of
 * importing `src/lib/db.ts` (which is `server-only`).
 */

const EXIT_OK = 0;
const EXIT_REFUSED = 1;
const EXIT_USAGE = 2;

const USAGE = [
  "Usage:",
  "  npm run admin:grant  -- <email>   give the admin role to a verified account",
  "  npm run admin:revoke -- <email>   remove the admin role",
].join("\n");

const argsSchema = z.tuple([z.enum(["grant", "revoke"]), z.email()]);

// Same env files as prisma.config.ts and Next.js; variables that are already set win.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

async function run(args: readonly string[]): Promise<number> {
  // Trimmed and lowercased like sign-up stores it (specs/002-user-auth FR-003).
  const parsed = argsSchema.safeParse([args[0], args[1]?.trim().toLowerCase()]);
  if (!parsed.success || args.length !== 2) {
    console.error(USAGE);
    return EXIT_USAGE;
  }
  const [command, email] = parsed.data;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is not set.");
    return EXIT_USAGE;
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, emailVerified: true, isAdmin: true },
    });
    if (!user) {
      console.error("No account with that email.");
      return EXIT_REFUSED;
    }

    if (command === "grant") {
      if (!user.emailVerified) {
        console.error("That account's email is not verified; nothing changed.");
        return EXIT_REFUSED;
      }
      if (user.isAdmin) {
        console.log(`User ${user.id} is already an admin.`);
        return EXIT_OK;
      }
      await prisma.user.update({ where: { id: user.id }, data: { isAdmin: true } });
      console.log(`Admin role granted to user ${user.id}.`);
      return EXIT_OK;
    }

    if (!user.isAdmin) {
      console.log(`User ${user.id} is not an admin.`);
      return EXIT_OK;
    }
    await prisma.user.update({ where: { id: user.id }, data: { isAdmin: false } });
    console.log(`Admin role removed from user ${user.id}.`);
    return EXIT_OK;
  } finally {
    await prisma.$disconnect();
  }
}

run(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`Failed: ${error instanceof Error ? error.name : "unknown error"}`);
    process.exitCode = EXIT_REFUSED;
  },
);
