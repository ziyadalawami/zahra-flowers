import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** One email written by the `file` transport (contracts/emails.md "Testing contract"). */
export type OutboxEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  type: "verification" | "passwordReset" | "passwordChanged";
  locale: "en" | "ar";
  links: string[];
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
      .map(async (file) => {
        const content = JSON.parse(await readFile(join(OUTBOX_DIR, file), "utf8")) as Omit<
          OutboxEmail,
          "sentAt"
        >;
        return { ...content, sentAt: Number(file.split("-", 1)[0]) };
      }),
  );
  return emails.sort((a, b) => a.sentAt - b.sentAt);
}

/** All emails of a type sent to an address, oldest first. */
export async function listEmails(to: string, type: OutboxEmail["type"]): Promise<OutboxEmail[]> {
  const all = await readOutbox();
  return all.filter((email) => email.to === to.toLowerCase() && email.type === type);
}

/** Waits for the newest email of a type sent to `to` after `after` (ms since epoch). */
export async function waitForEmail(
  to: string,
  type: OutboxEmail["type"],
  { after = 0, timeoutMs = 10_000 }: { after?: number; timeoutMs?: number } = {},
): Promise<OutboxEmail> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const matches = (await listEmails(to, type)).filter((email) => email.sentAt >= after);
    if (matches.length > 0) return matches[matches.length - 1];
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No ${type} email to ${to} after ${new Date(after).toISOString()}`);
}

/** Asserts that no email of a type reaches `to` after `after` within `waitMs`. */
export async function expectNoEmail(
  to: string,
  type: OutboxEmail["type"],
  { after, waitMs = 1500 }: { after: number; waitMs?: number },
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, waitMs));
  const matches = (await listEmails(to, type)).filter((email) => email.sentAt >= after);
  if (matches.length > 0) {
    throw new Error(`Expected no ${type} email to ${to}, found ${matches.length}`);
  }
}

/** Path (with locale) of an email's first link, for `page.goto`. */
export function linkPath(email: OutboxEmail): string {
  return new URL(email.links[0]).pathname;
}
