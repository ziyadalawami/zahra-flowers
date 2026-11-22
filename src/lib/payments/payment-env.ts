/**
 * Environment rules for online payments (specs/015-card-payments contracts/payments.md
 * "Environment", research R1, R2, R15). Pure, so `env.ts` and the unit tests share one copy.
 */

export const PAYMENT_PROVIDERS = ["stripe", "fake"] as const;
export type PaymentProviderName = (typeof PAYMENT_PROVIDERS)[number];

/** Stripe needs amounts in these currencies to end in 0, which minor-unit prices can't promise. */
export const THREE_DECIMAL_CURRENCIES = ["BHD", "JOD", "KWD", "OMR", "TND"] as const;

const MIN_SECRET_LENGTH = 32;

export type PaymentEnvValues = {
  PAYMENT_PROVIDER?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  PAYMENT_WEBHOOK_SECRET?: string;
  CRON_SECRET?: string;
  STORE_CURRENCY?: string;
  VERCEL_ENV?: string;
};

export type PaymentEnvIssue = { path: keyof PaymentEnvValues; message: string };

/** Every problem with the payment settings; an empty list means they are valid. */
export function paymentEnvIssues(values: PaymentEnvValues): PaymentEnvIssue[] {
  const issues: PaymentEnvIssue[] = [];
  const provider = values.PAYMENT_PROVIDER;

  if (provider === "stripe") {
    const key = values.STRIPE_SECRET_KEY ?? "";
    if (!key) {
      issues.push({ path: "STRIPE_SECRET_KEY", message: "is required when PAYMENT_PROVIDER=stripe" });
    } else if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) {
      // Test mode only (FR-008, SC-008): a live key must never start the store.
      issues.push({ path: "STRIPE_SECRET_KEY", message: "must be a Stripe test key; live keys are not allowed" });
    }
    if (!values.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_")) {
      issues.push({
        path: "STRIPE_WEBHOOK_SECRET",
        message: "is required when PAYMENT_PROVIDER=stripe and starts with whsec_",
      });
    }
    const currency = values.STORE_CURRENCY ?? "USD";
    if ((THREE_DECIMAL_CURRENCIES as readonly string[]).includes(currency)) {
      issues.push({
        path: "STORE_CURRENCY",
        message: "can't be a three-decimal currency with Stripe (amounts would have to end in 0)",
      });
    }
  }

  if (provider === "fake") {
    if ((values.PAYMENT_WEBHOOK_SECRET ?? "").length < MIN_SECRET_LENGTH) {
      issues.push({
        path: "PAYMENT_WEBHOOK_SECRET",
        message: `must be at least ${MIN_SECRET_LENGTH} characters when PAYMENT_PROVIDER=fake`,
      });
    }
    if (values.VERCEL_ENV === "production") {
      issues.push({ path: "PAYMENT_PROVIDER", message: "can't be fake in production" });
    }
  }

  if (values.VERCEL_ENV && (values.CRON_SECRET ?? "").length < MIN_SECRET_LENGTH) {
    issues.push({ path: "CRON_SECRET", message: `must be at least ${MIN_SECRET_LENGTH} characters on Vercel` });
  }
  return issues;
}
