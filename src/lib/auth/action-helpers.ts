import "server-only";
import { randomUUID } from "node:crypto";
import type { AppLocale } from "@/i18n/routing";
import type { ActionState } from "./action-state";
import { describeError, logAuthEvent } from "./log";
import { localeSchema } from "./schemas";

/** Stamps an answer with a unique nonce (see `ActionState`). */
export function withNonce(state: ActionState): ActionState {
  return state.status === "idle" ? state : { ...state, nonce: randomUUID() };
}

/** The locale bound to an action by the client, validated like any other input. */
export function parseActionLocale(value: unknown): AppLocale | null {
  const result = localeSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** A form value as text, for echoing non-password entries back (FR-028). */
export function formText(formData: FormData, field: string): string {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}

/**
 * Every action catches what it doesn't expect, logs it without personal data, and returns the
 * translated "something went wrong" key instead of throwing (constitution III).
 */
export function unexpectedErrorState(
  action: string,
  error: unknown,
  values?: Partial<Record<"name" | "email", string>>,
): ActionState {
  logAuthEvent("unexpected error", "failure", { reason: `${action}:${describeError(error)}` });
  return { status: "error", formError: "unexpected", values };
}
