"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { setCouponEnabledAction, type CouponFormActionData } from "@/app/[locale]/admin/coupons/actions";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

type State = AdminActionState<CouponFormActionData>;

/**
 * One button that disables or enables a coupon (specs/018-discount-coupons FR-020,
 * contracts/ui-coupons.md "CouponEnabledForm"). It sends the version the page was opened with, so
 * a page older than another save is refused.
 */
export function CouponEnabledForm({ id, version, enabled }: { id: string; version: number; enabled: boolean }) {
  const t = useTranslations("admin.coupons");
  const tCommon = useTranslations("admin.common");
  const locale = useLocale();
  const [state, formAction] = useActionState<State, FormData>(setCouponEnabledAction, INITIAL_ADMIN_ACTION_STATE);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status !== "idle") noticeRef.current?.focus();
  }, [state.nonce, state.status]);

  const notice =
    state.status === "stale"
      ? t("stale")
      : state.status === "forbidden"
        ? tCommon("forbidden")
        : state.status === "error"
          ? tCommon("genericError")
          : null;

  return (
    <form action={formAction} data-slot="coupon-enabled-form" className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="intent" value={enabled ? "disable" : "enable"} />
      {notice ? (
        <AdminNotice ref={noticeRef} tone="error">
          {notice}
        </AdminNotice>
      ) : null}
      {enabled ? null : <p className="text-sm text-muted-foreground">{t("disabledNote")}</p>}
      <div>
        <SubmitButton variant={enabled ? "outline" : "default"} pendingLabel={enabled ? t("disabling") : t("enabling")}>
          {enabled ? t("disable") : t("enable")}
        </SubmitButton>
      </div>
    </form>
  );
}
