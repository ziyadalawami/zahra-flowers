/*
 * Field lengths the auth forms show in the browser. Kept apart from schemas.ts, which imports
 * zod, so the login and sign-up pages don't ship zod (mobile-perf 2026-11-30). schemas.ts re-exports them.
 */
export const NAME_MAX_LENGTH = 100;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
