/**
 * Environment rules for Google login (specs/021-google-login contracts/environment.md, research
 * R12). Pure, so `env.ts` and the unit tests share one copy.
 *
 * `GOOGLE_LOGIN` unset or empty turns Google login off: no button, no provider, the callback is
 * not reachable (FR-006).
 */

export const GOOGLE_LOGIN_MODES = ["google", "fake"] as const;
export type GoogleLoginMode = (typeof GOOGLE_LOGIN_MODES)[number];

export type GoogleEnvValues = {
  GOOGLE_LOGIN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  VERCEL_ENV?: string;
};

export type GoogleEnvIssue = { path: keyof GoogleEnvValues; message: string };

function isMode(value: string): value is GoogleLoginMode {
  return (GOOGLE_LOGIN_MODES as readonly string[]).includes(value);
}

/** The configured mode, or `null` when Google login is off (or the value is invalid). */
export function googleLoginMode(values: GoogleEnvValues): GoogleLoginMode | null {
  const value = values.GOOGLE_LOGIN?.trim() ?? "";
  return isMode(value) ? value : null;
}

/** Every problem with the Google settings; an empty list means they are valid. */
export function googleEnvIssues(values: GoogleEnvValues): GoogleEnvIssue[] {
  const value = values.GOOGLE_LOGIN?.trim() ?? "";
  if (value === "") return [];
  if (!isMode(value)) {
    return [{ path: "GOOGLE_LOGIN", message: `must be one of ${GOOGLE_LOGIN_MODES.join(", ")}, or unset` }];
  }

  const issues: GoogleEnvIssue[] = [];
  if (value === "google") {
    if (!values.GOOGLE_CLIENT_ID?.trim()) {
      issues.push({ path: "GOOGLE_CLIENT_ID", message: "is required when GOOGLE_LOGIN=google" });
    }
    if (!values.GOOGLE_CLIENT_SECRET?.trim()) {
      issues.push({ path: "GOOGLE_CLIENT_SECRET", message: "is required when GOOGLE_LOGIN=google" });
    }
  }
  if (value === "fake" && values.VERCEL_ENV === "production") {
    issues.push({ path: "GOOGLE_LOGIN", message: "can't be fake in production" });
  }
  return issues;
}
