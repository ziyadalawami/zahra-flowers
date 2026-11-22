/**
 * One-line JSON payment logs (specs/015-card-payments FR-025, research R17). The parameter type
 * only allows ids, provider references, signals, statuses and reason keys: never names, emails,
 * addresses or card data (the store never sees card data).
 */
import { describeError } from "@/lib/auth/log";

export type PaymentLogEvent =
  | "payment attempt started"
  | "payment succeeded"
  | "payment failed"
  | "payment attempt expired"
  | "payment attempt cancelled"
  | "payment event ignored"
  | "payment event duplicate"
  | "payment webhook rejected"
  | "payment amount mismatch"
  | "payment order expired"
  | "payment switched to cash"
  | "payment refund recorded"
  | "payment provider unavailable"
  | "payment sweep failed"
  | "payment webhook failed";

type PaymentLogDetails = {
  orderId?: string;
  orderNumber?: string;
  attemptId?: string;
  sessionId?: string;
  paymentIntentId?: string;
  eventId?: string;
  eventType?: string;
  signal?: string;
  status?: string;
  /** A reason key, decline code or `describeError` output. */
  reason?: string;
};

const WARNINGS: ReadonlySet<PaymentLogEvent> = new Set([
  "payment failed",
  "payment webhook rejected",
  "payment amount mismatch",
  "payment provider unavailable",
  "payment sweep failed",
  "payment webhook failed",
]);

export function logPaymentEvent(event: PaymentLogEvent, details: PaymentLogDetails = {}): void {
  const line = JSON.stringify({ scope: "payments", event, ...details });
  if (WARNINGS.has(event)) console.warn(line);
  else console.info(line);
}

export { describeError };
