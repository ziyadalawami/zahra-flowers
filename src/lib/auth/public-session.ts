/**
 * The only session data the browser ever receives (contracts/routes.md HTTP surface):
 * no session token, IP address, user agent or extra user fields except `isAdmin`, which shows the
 * account menu's "Admin panel" link (specs/008-admin-panel FR-004).
 */
export type PublicSession = {
  user: { id: string; name: string; email: string; isAdmin: boolean };
  session: { expiresAt: string };
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/** Rebuilds Better Auth's get-session body in the contract shape, or null. */
export function toPublicSession(body: unknown): PublicSession | null {
  const root = asRecord(body);
  const user = asRecord(root?.user);
  const session = asRecord(root?.session);
  if (!user || !session) return null;

  const { id, name, email } = user;
  const expiresAt = session.expiresAt;
  if (typeof id !== "string" || typeof name !== "string" || typeof email !== "string") return null;

  const expiresAtText =
    expiresAt instanceof Date ? expiresAt.toISOString() : typeof expiresAt === "string" ? expiresAt : null;
  if (expiresAtText === null) return null;

  return { user: { id, name, email, isAdmin: user.isAdmin === true }, session: { expiresAt: expiresAtText } };
}

/**
 * Whether a session user (from `useSession` in the browser, whose type doesn't know our added
 * fields) is an admin. Only decides whether to show a link; the server checks every admin page
 * and action itself (FR-002).
 */
export function isAdminUser(user: unknown): boolean {
  return asRecord(user)?.isAdmin === true;
}
