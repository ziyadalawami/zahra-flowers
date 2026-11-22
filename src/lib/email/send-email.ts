import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AppLocale } from "@/i18n/routing";
import { env } from "@/lib/env";
import type { EmailType, RenderedEmail } from "./render";

export type OutgoingEmail = RenderedEmail & {
  to: string;
  type: EmailType;
  locale: AppLocale;
  /**
   * Test-only labels for order emails (specs/014-order-emails research R15). Only the `file`
   * transport writes them, so e2e tests can match an email to its order and status.
   */
  meta?: { orderNumber?: string; status?: string };
};

const OUTBOX_DIR = join(process.cwd(), ".outbox");

/**
 * Test-only failure domain (contracts/emails.md "Send failures in tests"). Only the `log` and
 * `file` transports honour it, and env.ts allows neither in production.
 */
const SEND_FAIL_DOMAIN = "@send-fail.test";

export class EmailSendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailSendError";
  }
}

async function sendWithResend(email: OutgoingEmail): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new EmailSendError(`Resend responded with ${response.status}`);
  }
}

function failIfTestDomain(email: OutgoingEmail): void {
  if (email.to.toLowerCase().endsWith(SEND_FAIL_DOMAIN)) {
    throw new EmailSendError("Simulated send failure for the test domain");
  }
}

async function writeToOutbox(email: OutgoingEmail): Promise<void> {
  await mkdir(OUTBOX_DIR, { recursive: true });
  const file = `${Date.now()}-${email.type}-${randomBytes(4).toString("hex")}.json`;
  const { to, subject, html, text, type, locale, links, meta } = email;
  await writeFile(
    join(OUTBOX_DIR, file),
    JSON.stringify({ to, subject, html, text, type, locale, links, ...(meta ? { meta } : {}) }, null, 2),
  );
}

/** Sends one email through the configured transport (research R4). Throws on failure. */
export async function sendEmail(email: OutgoingEmail): Promise<void> {
  switch (env.EMAIL_TRANSPORT) {
    case "resend":
      await sendWithResend(email);
      return;
    case "file":
      failIfTestDomain(email);
      await writeToOutbox(email);
      return;
    case "log":
      failIfTestDomain(email);
      console.info(
        JSON.stringify({ event: "email", type: email.type, locale: email.locale, subject: email.subject }),
      );
      console.info(`[email] to ${email.to}\n${email.text}\n`);
      return;
  }
}
