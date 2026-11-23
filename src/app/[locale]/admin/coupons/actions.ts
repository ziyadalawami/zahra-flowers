"use server";

import { redirect } from "@/i18n/navigation";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { logAdminEvent } from "@/lib/admin/log";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { createCoupon, readCoupon, setCouponEnabled, updateCoupon } from "@/lib/coupons/coupon-admin-store";
import { parseCouponInput, readCouponFormValues, type CouponInputField } from "@/lib/coupons/coupon-schemas";
import { storeToday } from "@/lib/coupons/coupon-store";
import { env } from "@/lib/env";
import { currencyFractionDigits } from "@/lib/money";

/**
 * Staff coupon actions (specs/018-discount-coupons contracts/routes.md "saveCouponAction" and
 * "setCouponEnabledAction"). Each calls `authorizeAdminAction` first; errors come back with the
 * typed values, success redirects to the coupon's page with a notice.
 */

export type CouponFormActionData = { values?: Record<CouponInputField, string> };
type State = AdminActionState<CouponFormActionData>;

const ID_PATTERN = /^[a-z0-9]{20,40}$/;

function readId(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : null;
}

function readVersion(value: FormDataEntryValue | null): number | null {
  const version = typeof value === "string" && /^\d{1,9}$/.test(value) ? Number.parseInt(value, 10) : NaN;
  return Number.isSafeInteger(version) && version >= 1 ? version : null;
}

/** Creates a coupon, or saves an edit when `id` and `version` are sent (FR-018, FR-020–FR-023). */
export async function saveCouponAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const id = readId(formData.get("id"));
  const editing = formData.get("id") !== null;
  const auth = await authorizeAdminAction(locale, id ? `/admin/coupons/${id}` : "/admin/coupons/new");
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const values = readCouponFormValues(formData);
  const version = readVersion(formData.get("version"));
  if (editing && (!id || version === null)) return withAdminNonce({ status: "error", data: { values } });

  try {
    const now = new Date();
    const stored = id ? await readCoupon(id, now) : null;
    if (id && !stored) return withAdminNonce({ status: "error", data: { values } });
    // A used coupon's code and kind are read-only in the form; the stored ones are kept.
    if (stored?.hasOrders) {
      values.code = values.code || stored.code;
      values.kind = values.kind || stored.kind;
    }
    const parsed = parseCouponInput(values, {
      today: storeToday(now),
      fractionDigits: currencyFractionDigits(env.STORE_CURRENCY),
      storedExpiresOn: stored?.expiresOn ?? null,
    });
    if (!parsed.ok) return withAdminNonce({ status: "invalid", fieldErrors: parsed.fieldErrors, data: { values } });

    if (!id || version === null) {
      const created = await createCoupon(parsed.data);
      if (!created.ok) return withAdminNonce({ status: "invalid", fieldErrors: { code: created.error }, data: { values } });
      logAdminEvent("coupon created", "success", { adminId: auth.adminId, couponId: created.id });
      redirect({ href: { pathname: `/admin/coupons/${created.id}`, query: { notice: "created" } }, locale });
      return withAdminNonce({ status: "success" });
    }

    const updated = await updateCoupon(id, version, parsed.data);
    if (!updated.ok) {
      if (updated.error === "stale") {
        logAdminEvent("coupon stale", "failure", { adminId: auth.adminId, couponId: id });
        return withAdminNonce({ status: "stale", data: { values } });
      }
      if (updated.error === "missing") return withAdminNonce({ status: "error", data: { values } });
      const field = updated.error === "lockedWhenUsed" && stored?.kind !== parsed.data.kind ? "kind" : "code";
      return withAdminNonce({ status: "invalid", fieldErrors: { [field]: updated.error }, data: { values } });
    }
    logAdminEvent("coupon updated", "success", { adminId: auth.adminId, couponId: id });
    redirect({ href: { pathname: `/admin/coupons/${id}`, query: { notice: "saved" } }, locale });
    return withAdminNonce({ status: "success" });
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, couponId: id ?? undefined, reason: `saveCoupon:${describeError(error)}` });
    return withAdminNonce({ status: "error", data: { values } });
  }
}

/** Disables or enables a coupon (FR-020); a page opened before another save is refused. */
export async function setCouponEnabledAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const id = readId(formData.get("id"));
  const auth = await authorizeAdminAction(locale, id ? `/admin/coupons/${id}` : "/admin/coupons");
  if (!auth.ok) return withAdminNonce({ status: auth.status });
  const version = readVersion(formData.get("version"));
  const intent = formData.get("intent");
  if (!id || version === null || (intent !== "enable" && intent !== "disable")) return withAdminNonce({ status: "error" });

  try {
    if (!(await setCouponEnabled(id, version, intent === "enable"))) {
      logAdminEvent("coupon stale", "failure", { adminId: auth.adminId, couponId: id });
      return withAdminNonce({ status: "stale" });
    }
    logAdminEvent(intent === "enable" ? "coupon enabled" : "coupon disabled", "success", { adminId: auth.adminId, couponId: id });
    redirect({ href: { pathname: `/admin/coupons/${id}`, query: { notice: intent === "enable" ? "enabled" : "disabled" } }, locale });
    return withAdminNonce({ status: "success" });
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, couponId: id, reason: `setCouponEnabled:${describeError(error)}` });
    return withAdminNonce({ status: "error" });
  }
}

/** `redirect()` works by throwing; let it through the catch block. */
function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}
