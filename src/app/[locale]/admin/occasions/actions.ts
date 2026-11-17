"use server";

import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { occasionInputSchema, catalogTextFieldErrors, readCatalogText } from "@/lib/admin/catalog-text-input";
import { updateOccasionText } from "@/lib/admin/catalog-text-store";
import { logAdminEvent } from "@/lib/admin/log";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import type { CatalogTextActionData } from "@/components/admin/catalog-text-form";

type State = AdminActionState<CatalogTextActionData>;

/** Saves an occasion's names and descriptions (specs/008-admin-panel FR-016, FR-017, US6-4). */
export async function saveOccasionAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const rawId = formData.get("occasionId");
  const occasionId = typeof rawId === "string" && /^[a-z0-9]{20,40}$/.test(rawId) ? rawId : null;
  const auth = await authorizeAdminAction(locale, occasionId ? `/admin/occasions/${occasionId}` : "/admin/occasions");
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const values = readCatalogText(formData);
  const parsed = occasionInputSchema.safeParse({ occasionId: rawId, ...values });
  if (!parsed.success) {
    return withAdminNonce({ status: "invalid", fieldErrors: catalogTextFieldErrors(parsed.error), data: { values } });
  }
  const { occasionId: id, ...text } = parsed.data;
  try {
    if (!(await updateOccasionText(id, text))) return withAdminNonce({ status: "error", data: { values } });
    revalidateCatalog();
    logAdminEvent("occasion updated", "success", { adminId: auth.adminId, occasionId: id });
    return withAdminNonce({ status: "success", data: { values: text } });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, occasionId: id, reason: `saveOccasion:${describeError(error)}` });
    return withAdminNonce({ status: "error", data: { values } });
  }
}
