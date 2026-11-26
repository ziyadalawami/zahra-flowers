/**
 * One-line JSON auth logs (research R15). Never pass passwords, tokens or full email
 * addresses: identify people by user id, or by the email's HMAC key from `throttle-store.ts`.
 */

export type AuthEvent =
  | "sign-up"
  | "verification sent"
  | "verified"
  | "login success"
  | "login failure"
  | "throttled"
  | "reset requested"
  | "reset completed"
  | "logout"
  | "email failure"
  | "cart merge failure"
  | "google login start"
  | "google login success"
  | "google login failure"
  | "google linked"
  | "google link removed unverified password"
  | "unexpected error";

type AuthLogDetails = {
  userId?: string;
  emailKey?: string;
  /** HMAC of the client IP from `throttle-store.ts` (specs/020 research R11). */
  deviceKey?: string;
  reason?: string;
};

export function logAuthEvent(
  event: AuthEvent,
  outcome: "success" | "failure",
  details: AuthLogDetails = {},
): void {
  const line = JSON.stringify({ scope: "auth", event, outcome, ...details });
  if (outcome === "failure") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

/** Short, safe description of an unknown error: its name and code, never its message. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    const code =
      "code" in error && typeof (error as { code: unknown }).code === "string"
        ? `:${(error as { code: string }).code}`
        : "";
    return `${error.name}${code}`;
  }
  return typeof error;
}
