"use server";

import { refresh, revalidatePath } from "next/cache";
import type { DeliverySettingsActionData } from "@/components/admin/delivery-settings-form";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { parseDeliverySettings, readDeliverySettingsForm } from "@/lib/admin/delivery-settings-input";
import { saveDeliverySettings } from "@/lib/admin/delivery-settings-store";
import { logAdminEvent } from "@/lib/admin/log";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { env } from "@/lib/env";

type State = AdminActionState<DeliverySettingsActionData>;

/**
 * Saves the delivery slots and fee (specs/012-delivery-slots-fee FR-016–FR-020,
 * contracts/routes-and-actions.md "saveDeliverySettingsAction"). Passed straight to
 * `useActionState` with a hidden `locale`, so it works without JavaScript. Checkout and cart read
 * the settings on every request (SC-004); the About page shows the slot times and is prerendered,
 * so it is marked stale here.
 */
export async function saveDeliverySettingsAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const auth = await authorizeAdminAction(locale, "/admin/delivery");
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const values = readDeliverySettingsForm(formData);
  const parsed = parseDeliverySettings(values, env.STORE_CURRENCY);
  if (!parsed.ok) {
    if (parsed.fieldErrors.form) return withAdminNonce({ status: "error", data: { values } });
    return withAdminNonce({ status: "invalid", fieldErrors: parsed.fieldErrors, data: { values } });
  }
  try {
    const result = await saveDeliverySettings(parsed.data);
    if (!result.ok) {
      logAdminEvent("delivery settings stale", "failure", { adminId: auth.adminId, version: parsed.data.version });
      return withAdminNonce({ status: "stale", data: { values } });
    }
    logAdminEvent("delivery settings saved", "success", { adminId: auth.adminId, version: result.version });
    // The page's bookings table and the form's version are read again.
    refresh();
    revalidatePath("/[locale]/about", "page");
    return withAdminNonce({ status: "success" });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, reason: `saveDeliverySettings:${describeError(error)}` });
    return withAdminNonce({ status: "error", data: { values } });
  }
}
