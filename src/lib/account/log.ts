import { describeError } from "@/lib/auth/log";

/**
 * One-line JSON logs for the account page (specs/009-user-profile research R11, FR-028). Only
 * ids and short reasons: never names, phones, addresses, labels, emails or passwords.
 */
export type AccountEvent =
  | "profile updated"
  | "address created"
  | "address updated"
  | "address deleted"
  | "default changed"
  | "address limit"
  | "password changed"
  | "password change refused"
  | "password link sent"
  | "owner not found"
  | "unexpected error";

type AccountLogDetails = {
  userId?: string;
  /** The record a customer asked for that is missing or someone else's (specs/020 FR-035). */
  kind?: "address";
  addressId?: string;
  reason?: string;
};

export function logAccountEvent(
  event: AccountEvent,
  outcome: "success" | "failure",
  details: AccountLogDetails = {},
): void {
  const line = JSON.stringify({ scope: "account", event, outcome, ...details });
  if (outcome === "failure") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export { describeError };
