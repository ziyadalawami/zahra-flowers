import { z } from "zod";

/**
 * Why the login page was opened; it shows a short note for each (specs/007-checkout US2,
 * specs/008-admin-panel FR-003, FR-003a). Anything else is ignored.
 */
export const LOGIN_REASONS = ["checkout", "orders", "admin", "adminReauth"] as const;

export type LoginReason = (typeof LOGIN_REASONS)[number];

export const loginReasonSchema = z.enum(LOGIN_REASONS).optional().catch(undefined);
