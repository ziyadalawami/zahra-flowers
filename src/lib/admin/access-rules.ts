/**
 * Who may use the admin panel (specs/008-admin-panel FR-002, FR-003, FR-003a, research R2).
 * Pure, so every branch is unit-tested; `access.ts` applies the answer on the server.
 */

/** Admin pages and changes need a login from the last 12 hours (FR-003a). */
export const ADMIN_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** `login`: no session. `home`: not an admin. `reauth`: admin login too old. `ok`: allowed. */
export type AdminAccess = "ok" | "login" | "home" | "reauth";

export type AdminSessionInput = {
  user: { isAdmin: boolean };
  /** Sessions are never extended (`disableSessionRefresh`), so this is the login time. */
  session: { createdAt: Date };
} | null;

export function adminAccess({ session, now }: { session: AdminSessionInput; now: Date }): AdminAccess {
  if (!session) return "login";
  if (!session.user.isAdmin) return "home";
  if (now.getTime() - session.session.createdAt.getTime() > ADMIN_SESSION_MAX_AGE_MS) return "reauth";
  return "ok";
}
