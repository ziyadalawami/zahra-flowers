import "server-only";
import { z } from "zod";
import { isSecureOrigin, productionUrlIssues } from "@/lib/auth/cookie-policy";
import { googleEnvIssues, googleLoginMode } from "@/lib/auth/google-env";
import { PAYMENT_PROVIDERS, paymentEnvIssues } from "@/lib/payments/payment-env";

const EMAIL_TRANSPORTS = ["resend", "log", "file"] as const;

export type EmailTransport = (typeof EMAIL_TRANSPORTS)[number];

function isSupportedCurrency(code: string): boolean {
  return Intl.supportedValuesOf("currency").includes(code);
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const envSchema = z
  .object({
    DATABASE_URL: z.url({ message: "must be a PostgreSQL connection URL" }),
    BETTER_AUTH_SECRET: z
      .string({ message: "is required" })
      .min(32, { message: "must be at least 32 characters (32 random bytes, base64)" }),
    BETTER_AUTH_URL: z
      .url({ message: "must be the public site origin, e.g. https://example.com" })
      .refine((value) => !value.endsWith("/"), { message: "must not end with a slash" }),
    EMAIL_TRANSPORT: z.enum(EMAIL_TRANSPORTS, {
      message: `must be one of ${EMAIL_TRANSPORTS.join(", ")}`,
    }),
    EMAIL_FROM: z.string({ message: "is required" }).trim().min(1, { message: "is required" }),
    RESEND_API_KEY: z.string().optional(),
    // The store's one currency (constitution Principle VIII). Nothing else names a currency.
    STORE_CURRENCY: z
      .string()
      .regex(/^[A-Z]{3}$/, { message: "must be a three-letter currency code, e.g. USD" })
      .refine(isSupportedCurrency, { message: "is not a currency this runtime can format" })
      .default("USD"),
    // The store's own clock for delivery dates and the same-day cut-off (specs/007-checkout
    // research R2). No default: a wrong zone would silently move the cut-off.
    STORE_TIME_ZONE: z
      .string({ message: "is required (an IANA time zone name, e.g. Asia/Riyadh)" })
      .min(1, { message: "is required (an IANA time zone name, e.g. Asia/Riyadh)" })
      .refine(isTimeZone, { message: "must be an IANA time zone name, e.g. Asia/Riyadh" }),
    // Online payments (specs/015-card-payments contracts/payments.md "Environment").
    PAYMENT_PROVIDER: z.enum(PAYMENT_PROVIDERS, { message: `must be one of ${PAYMENT_PROVIDERS.join(", ")}` }),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    PAYMENT_WEBHOOK_SECRET: z.string().optional(),
    CRON_SECRET: z.string().optional(),
    VERCEL_ENV: z.string().optional(),
    // Google login (specs/021-google-login contracts/environment.md): google, fake or unset (off).
    GOOGLE_LOGIN: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.EMAIL_TRANSPORT === "resend" && !value.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "is required when EMAIL_TRANSPORT=resend",
      });
    }
    if (value.VERCEL_ENV === "production" && value.EMAIL_TRANSPORT !== "resend") {
      ctx.addIssue({
        code: "custom",
        path: ["EMAIL_TRANSPORT"],
        message: "must be resend in production",
      });
    }
    for (const message of productionUrlIssues({ url: value.BETTER_AUTH_URL, vercelEnv: value.VERCEL_ENV })) {
      ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_URL"], message });
    }
    for (const issue of paymentEnvIssues(value)) {
      ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
    }
    for (const issue of googleEnvIssues(value)) {
      ctx.addIssue({ code: "custom", path: [issue.path], message: issue.message });
    }
  });

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment configuration (see .env.example and research R11):\n${problems}`,
    );
  }
  return result.data;
}

/**
 * Validated configuration (research R11, constitution VI). Parsed once when first imported,
 * so a missing or invalid value fails at server start, not at the first email.
 */
export const env = parseEnv();

/**
 * Whether identity cookies get the `Secure` flag: true whenever the site is served over https,
 * which production must be (specs/020-roles-security-hardening research R8).
 */
export const SECURE_COOKIES = isSecureOrigin(env.BETTER_AUTH_URL);

/**
 * How Google login runs: the real provider, the test stand-in (research R13), or `null` when it
 * is off and the pages show no Google button (specs/021-google-login FR-006).
 */
export const GOOGLE_LOGIN_MODE = googleLoginMode(env);
export const GOOGLE_LOGIN_ENABLED = GOOGLE_LOGIN_MODE !== null;
