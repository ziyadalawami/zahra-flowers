import "server-only";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { auth } from "./auth";

/** The current session for server code, or null. Reading it makes the page dynamic. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Logged-in users opening login, sign-up or forgot-password go Home instead (FR-018). */
export async function redirectIfLoggedIn(locale: AppLocale): Promise<void> {
  const session = await getSession();
  if (session) {
    redirect({ href: "/", locale });
  }
}
