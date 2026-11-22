/**
 * Fixed secrets for the e2e web server's fake payment gateway (specs/015-card-payments research
 * R2). Shared by `playwright.config.ts` and the tests; test-only values, never used elsewhere.
 */
export const E2E_PAYMENT_WEBHOOK_SECRET = "e2e-fake-payment-webhook-secret-0123456789";
export const E2E_CRON_SECRET = "e2e-payment-expiry-cron-secret-0123456789ab";
