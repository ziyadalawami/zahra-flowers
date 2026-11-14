/**
 * Maps Better Auth errors to our error keys (research R9). Errors arrive as `unknown` and are
 * narrowed by shape, so this module doesn't depend on Better Auth's classes.
 */

export type LoginErrorKey = "invalidCredentials" | "emailNotVerified" | "unexpected";

function readStringProperty(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null || !(key in value)) return undefined;
  const property: unknown = (value as Record<string, unknown>)[key];
  return typeof property === "string" ? property : undefined;
}

/** The Better Auth error code (e.g. `INVALID_EMAIL_OR_PASSWORD`), if the error carries one. */
export function getAuthErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const body: unknown = "body" in error ? (error as { body: unknown }).body : undefined;
  return readStringProperty(body, "code") ?? readStringProperty(error, "code");
}

export function mapLoginError(error: unknown): LoginErrorKey {
  switch (getAuthErrorCode(error)) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_EMAIL":
      return "invalidCredentials";
    case "EMAIL_NOT_VERIFIED":
      return "emailNotVerified";
    default:
      return "unexpected";
  }
}

/** True for a Prisma unique-constraint violation (P2002). */
export function isUniqueConstraintError(error: unknown): boolean {
  return readStringProperty(error, "code") === "P2002";
}
