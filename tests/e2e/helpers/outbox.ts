import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** One email written by the `file` transport (contracts/emails.md "Testing contract"). */
export type OutboxEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  type: "verification" | "passwordReset" | "passwordChanged" | "googleLinked" | "orderConfirmation" | "orderStatus";
  locale: "en" | "ar";
  links: string[];
  /** Order emails only: the order and new status (specs/014-order-emails research R15). */
  meta?: { orderNumber?: string; status?: string };
  /** Milliseconds since epoch, from the file name. */
  sentAt: number;
};

const OUTBOX_DIR = join(process.cwd(), ".outbox");

async function readOutbox(): Promise<OutboxEmail[]> {
  let files: string[];
  try {
    files = await readdir(OUTBOX_DIR);
  } catch {
    return [];
  }
  const emails = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file): Promise<OutboxEmail | null> => {
        try {
          const content = JSON.parse(await readFile(join(OUTBOX_DIR, file), "utf8")) as Omit<OutboxEmail, "sentAt">;
          return { ...content, sentAt: Number(file.split("-", 1)[0]) };
        } catch {
          // A file the server is still writing: the next poll reads it whole.
          return null;
        }
      }),
  );
  return emails.filter((email): email is OutboxEmail => email !== null).sort((a, b) => a.sentAt - b.sentAt);
}

/** All emails of a type sent to an address, oldest first. */
export async function listEmails(to: string, type: OutboxEmail["type"]): Promise<OutboxEmail[]> {
  const all = await readOutbox();
  return all.filter((email) => email.to === to.toLowerCase() && email.type === type);
}

/** Narrows order emails to one order and/or new status (specs/014-order-emails). */
type OrderMatch = { orderNumber?: string; status?: string };

function matchesOrder(email: OutboxEmail, { orderNumber, status }: OrderMatch): boolean {
  if (orderNumber !== undefined && email.meta?.orderNumber !== orderNumber) return false;
  if (status !== undefined && email.meta?.status !== status) return false;
  return true;
}

/**
 * Waits for the newest email of a type sent to `to` after `after` (ms since epoch). Order emails
 * are sent after the response (014 research R1), so tests always wait for them.
 */
export async function waitForEmail(
  to: string,
  type: OutboxEmail["type"],
  { after = 0, timeoutMs = 10_000, ...order }: { after?: number; timeoutMs?: number } & OrderMatch = {},
): Promise<OutboxEmail> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const matches = (await listEmails(to, type)).filter(
      (email) => email.sentAt >= after && matchesOrder(email, order),
    );
    if (matches.length > 0) return matches[matches.length - 1];
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No ${type} email to ${to} after ${new Date(after).toISOString()}`);
}

/** How many emails of a type reached `to` after `after`, optionally for one order and status. */
export async function countEmails(
  to: string,
  type: OutboxEmail["type"],
  { after = 0, ...order }: { after?: number } & OrderMatch = {},
): Promise<number> {
  const matches = (await listEmails(to, type)).filter((email) => email.sentAt >= after && matchesOrder(email, order));
  return matches.length;
}

/** Asserts that no email of a type reaches `to` after `after` within `waitMs`. */
export async function expectNoEmail(
  to: string,
  type: OutboxEmail["type"],
  { after, waitMs = 1500, ...order }: { after: number; waitMs?: number } & OrderMatch,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  const found = await countEmails(to, type, { after, ...order });
  if (found > 0) {
    throw new Error(`Expected no ${type} email to ${to}, found ${found}`);
  }
}

/** Path (with locale) of an email's first link, for `page.goto`. */
export function linkPath(email: OutboxEmail): string {
  return new URL(email.links[0]).pathname;
}
