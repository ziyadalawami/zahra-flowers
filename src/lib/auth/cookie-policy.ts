/**
 * One rule for every cookie that identifies someone (specs/020-roles-security-hardening FR-029,
 * FR-033, research R8): the session cookie and the guest cart cookie are hidden from page scripts,
 * not sent with requests other websites start (except top-level link clicks), and sent only over
 * encrypted connections whenever the site itself is served over https. Pure, so it is unit-tested;
 * `env.ts` applies it to `BETTER_AUTH_URL`.
 */

export function isSecureOrigin(url: string): boolean {
  return url.startsWith("https://");
}

/** Start-up problems with the site origin: production must be served over https. */
export function productionUrlIssues({ url, vercelEnv }: { url: string; vercelEnv: string | undefined }): string[] {
  return vercelEnv === "production" && !isSecureOrigin(url) ? ["must start with https:// in production"] : [];
}

/** The options shared by the session and guest cart cookies. */
export function identityCookieOptions(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };
}
