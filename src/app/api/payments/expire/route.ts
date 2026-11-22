import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { describeError, logPaymentEvent } from "@/lib/payments/log";
import { expireOverduePayments, purgeOldPaymentEvents, revalidateAfterExpiry } from "@/lib/payments/payment-expiry";

/**
 * The scheduled sweep (specs/015-card-payments contracts/payments.md "GET /api/payments/expire",
 * research R9): Vercel Cron calls it once a day with `Authorization: Bearer ${CRON_SECRET}`.
 * It is only a backstop: Vercel Hobby fails the deployment for crons that run more than once a
 * day, so the page and action sweeps (`sweepOverduePayments`) are the main way orders expire.
 * Without a configured secret (local development) it always answers 401.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(header: string | null): boolean {
  const secret = env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function GET(request: Request): Promise<Response> {
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const now = new Date();
    const result = await expireOverduePayments(now);
    revalidateAfterExpiry(result, "route");
    const purged = await purgeOldPaymentEvents(now);
    return Response.json({ expired: result.expired, paid: result.paid, purged });
  } catch (error) {
    logPaymentEvent("payment sweep failed", { reason: describeError(error) });
    return Response.json({ error: "sweep failed" }, { status: 500 });
  }
}
