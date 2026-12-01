/*
 * The order limits the checkout pages show in the browser. Kept apart from order-rules.ts, which
 * imports zod (mobile-perf 2026-11-30); order-rules.ts re-exports them.
 */

/**
 * At most this many open orders (Pending, Preparing or Out for delivery) per account
 * (specs/007-checkout FR-020a; specs/013-order-tracking-cancel clarification, FR-022).
 */
export const MAX_OPEN_ORDERS = 5;
/** At most this many orders per account per store calendar day (FR-020a). */
export const MAX_ORDERS_PER_DAY = 10;
