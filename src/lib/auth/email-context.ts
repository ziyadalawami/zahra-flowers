import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { hasLocale } from "next-intl";
import { routing, type AppLocale } from "@/i18n/routing";

type EmailContext = { locale: AppLocale; sendFailed: boolean };

const storage = new AsyncLocalStorage<EmailContext>();

/**
 * Runs `fn` (an `auth.api.*` call) with the page's locale available to Better Auth's email
 * callbacks, which only receive the user, a URL and a token (research R5).
 */
export function runWithEmailLocale<T>(locale: AppLocale, fn: () => Promise<T>): Promise<T> {
  return storage.run({ locale, sendFailed: false }, fn);
}

/** The request's locale, then the user's sign-up locale, then English (FR-031). */
export function getEmailLocale(fallback?: string | null): AppLocale {
  const context = storage.getStore();
  if (context) return context.locale;
  if (hasLocale(routing.locales, fallback)) return fallback;
  return routing.defaultLocale;
}

/** Called by the email callbacks when the transport throws; they don't rethrow. */
export function markEmailSendFailed(): void {
  const context = storage.getStore();
  if (context) context.sendFailed = true;
}

export function didEmailSendFail(): boolean {
  return storage.getStore()?.sendFailed ?? false;
}
