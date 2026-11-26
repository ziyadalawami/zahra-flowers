import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, sql, waitForAuthFormHydration } from "./users";

// specs/021-google-login: drives the stand-in Google page (`GOOGLE_LOGIN=fake`, research R13).

export const GOOGLE_BUTTON = {
  en: { login: "Log in with Google", signup: "Sign up with Google" },
  ar: { login: "تسجيل الدخول عبر Google", signup: "إنشاء حساب عبر Google" },
} as const;

export const GOOGLE_ERRORS = {
  cancelled: "Google login was cancelled.",
  emailNotVerified: "Google hasn't confirmed this email address yet.",
  accountMismatch: "This email is already connected to a different Google account.",
  failed: "Google login didn't work.",
} as const;

/** A fresh Google account id (`sub`), so tests never share Google identities. */
export function uniqueGoogleSub(): string {
  return `g-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

type GoogleIdentity = {
  sub?: string;
  email: string;
  name?: string;
  emailVerified?: boolean;
  decision?: "approve" | "cancel";
};

/** Presses the Google button on the page the browser is on and waits for the fake Google page. */
export async function openFakeGoogle(page: Page, { locale = "en", from = "login" } = {} as {
  locale?: "en" | "ar";
  from?: "login" | "signup";
}): Promise<void> {
  await waitForAuthFormHydration(page);
  await page.getByRole("button", { name: GOOGLE_BUTTON[locale][from] }).click();
  await expect(page).toHaveURL(/\/test-google\/authorize/);
}

/** Answers the fake Google page as the given Google account. */
export async function answerFakeGoogle(
  page: Page,
  { sub = uniqueGoogleSub(), email, name = "", emailVerified = true, decision = "approve" }: GoogleIdentity,
): Promise<void> {
  await page.getByLabel("Google account id (sub)").fill(sub);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email verified by Google").setChecked(emailVerified);
  await page.getByRole("button", { name: decision === "approve" ? "Approve" : "Cancel" }).click();
}

/** Opens `startUrl`, presses the Google button and answers the fake page. */
export async function loginWithFakeGoogle(
  page: Page,
  identity: GoogleIdentity & { startUrl?: string; locale?: "en" | "ar"; from?: "login" | "signup" },
): Promise<void> {
  const { locale = "en", from = "login" } = identity;
  await page.goto(identity.startUrl ?? `/${locale}/${from}`);
  await openFakeGoogle(page, { locale, from });
  await answerFakeGoogle(page, identity);
  await expect(page).not.toHaveURL(/\/test-google\//);
}

/** The Google account rows of a user, with the fields the store must never keep. */
export async function googleAccounts(email: string) {
  return sql<{ account_id: string; access_token: string | null; refresh_token: string | null; id_token: string | null }>(
    `select a.account_id, a.access_token, a.refresh_token, a.id_token
     from accounts a join users u on u.id = a.user_id
     where u.email = $1 and a.provider_id = 'google'`,
    [email.toLowerCase()],
  );
}

/** The provider ids of a user's account rows (`credential`, `google`), sorted. */
export async function providerIds(email: string): Promise<string[]> {
  const rows = await sql<{ provider_id: string }>(
    `select a.provider_id from accounts a join users u on u.id = a.user_id where u.email = $1 order by a.provider_id`,
    [email.toLowerCase()],
  );
  return rows.map((row) => row.provider_id);
}

export async function countUsers(email: string): Promise<number> {
  const rows = await sql<{ count: string }>("select count(*) from users where email = $1", [email.toLowerCase()]);
  return Number(rows[0].count);
}
