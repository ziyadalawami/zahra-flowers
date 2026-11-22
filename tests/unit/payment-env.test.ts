import { describe, expect, it } from "vitest";
import { paymentEnvIssues, type PaymentEnvValues } from "@/lib/payments/payment-env";

/** specs/015-card-payments contracts/payments.md "Environment" (FR-008, SC-008). */

const SECRET = "x".repeat(32);
const STRIPE_OK: PaymentEnvValues = {
  PAYMENT_PROVIDER: "stripe",
  STRIPE_SECRET_KEY: "sk_test_abc",
  STRIPE_WEBHOOK_SECRET: "whsec_abc",
};
const paths = (values: PaymentEnvValues) => paymentEnvIssues(values).map((issue) => issue.path);

describe("paymentEnvIssues", () => {
  it("accepts Stripe test keys, including restricted test keys", () => {
    expect(paths(STRIPE_OK)).toEqual([]);
    expect(paths({ ...STRIPE_OK, STRIPE_SECRET_KEY: "rk_test_abc" })).toEqual([]);
  });

  it.each(["sk_live_abc", "rk_live_abc", "pk_test_abc", ""])("refuses the key %j", (key) => {
    expect(paths({ ...STRIPE_OK, STRIPE_SECRET_KEY: key })).toEqual(["STRIPE_SECRET_KEY"]);
  });

  it("needs a whsec_ webhook secret with Stripe", () => {
    expect(paths({ ...STRIPE_OK, STRIPE_WEBHOOK_SECRET: undefined })).toEqual(["STRIPE_WEBHOOK_SECRET"]);
    expect(paths({ ...STRIPE_OK, STRIPE_WEBHOOK_SECRET: "abc" })).toEqual(["STRIPE_WEBHOOK_SECRET"]);
  });

  it.each(["BHD", "JOD", "KWD", "OMR", "TND"])("refuses the three-decimal currency %s with Stripe", (currency) => {
    expect(paths({ ...STRIPE_OK, STORE_CURRENCY: currency })).toEqual(["STORE_CURRENCY"]);
  });

  it("allows three-decimal currencies with the fake gateway", () => {
    expect(paths({ PAYMENT_PROVIDER: "fake", PAYMENT_WEBHOOK_SECRET: SECRET, STORE_CURRENCY: "KWD" })).toEqual([]);
  });

  it("needs a 32-character webhook secret with the fake gateway", () => {
    expect(paths({ PAYMENT_PROVIDER: "fake" })).toEqual(["PAYMENT_WEBHOOK_SECRET"]);
    expect(paths({ PAYMENT_PROVIDER: "fake", PAYMENT_WEBHOOK_SECRET: "short" })).toEqual(["PAYMENT_WEBHOOK_SECRET"]);
  });

  it("refuses the fake gateway in production", () => {
    expect(
      paths({ PAYMENT_PROVIDER: "fake", PAYMENT_WEBHOOK_SECRET: SECRET, VERCEL_ENV: "production", CRON_SECRET: SECRET }),
    ).toEqual(["PAYMENT_PROVIDER"]);
  });

  it("needs a cron secret on Vercel only", () => {
    expect(paths({ ...STRIPE_OK, VERCEL_ENV: "preview" })).toEqual(["CRON_SECRET"]);
    expect(paths({ ...STRIPE_OK, VERCEL_ENV: "preview", CRON_SECRET: SECRET })).toEqual([]);
    expect(paths(STRIPE_OK)).toEqual([]);
  });
});
