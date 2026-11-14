import type { AppLocale } from "@/i18n/routing";
import type { AuthErrorKey, AuthField } from "./schemas";

/**
 * Serializable result of every auth Server Action (contracts/routes.md). Actions return
 * translation keys only; the client turns them into text.
 */
export type ActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "success";
      /** Unique per answer, so repeated identical results still refocus and restart timers. */
      nonce?: string;
      /** Address the email went to (sign-up "check your email"). */
      email?: string;
      /** Where to go next (login): a path without the locale prefix, plus its locale. */
      redirectTo?: string;
      redirectLocale?: AppLocale;
    }
  | {
      status: "error";
      nonce?: string;
      formError?: AuthErrorKey;
      fieldErrors?: Partial<Record<AuthField, AuthErrorKey>>;
      /** Non-password entries, so the form keeps them (FR-028). */
      values?: Partial<Record<"name" | "email", string>>;
      retryAfterSeconds?: number;
      unverified?: boolean;
    };

export const INITIAL_ACTION_STATE: ActionState = { status: "idle" };
