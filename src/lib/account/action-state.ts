/**
 * Result of every account Server Action (specs/009-user-profile data-model.md "Action state").
 * Serializable; errors are translation keys, never text. Passwords are never echoed back in
 * `values` (FR-024). A logged-out post is redirected to log in, and an address that is gone is
 * redirected to `/account?notice=missing`, so neither is a state here.
 */
export type AccountFormError =
  | "unexpected"
  | "limit"
  | "tooManyAttempts"
  /** "Set a password" (specs/021-google-login FR-022): the reset email's own limits and failure. */
  | "resendTooSoon"
  | "emailSendFailed";

export type AccountActionState =
  | { status: "idle"; nonce?: undefined }
  | {
      status: "success";
      nonce?: string;
      /** The saved values in their stored form, so a remounted form shows what was saved. */
      values?: Record<string, string>;
    }
  | { status: "confirm"; nonce?: string }
  | {
      status: "error";
      nonce?: string;
      formError?: AccountFormError;
      /** Field name → translation key; the form maps each key to its namespace. */
      fieldErrors?: Record<string, string>;
      /** Non-password values typed by the user, so the form keeps them (FR-025). */
      values?: Record<string, string>;
      retryAfterSeconds?: number;
    };

export const INITIAL_ACCOUNT_ACTION_STATE: AccountActionState = { status: "idle" };

/** Stamps a fresh nonce on every answer, so a repeated identical result still moves focus. */
export function withAccountNonce(state: AccountActionState): AccountActionState {
  return state.status === "idle" ? state : { ...state, nonce: crypto.randomUUID() };
}
