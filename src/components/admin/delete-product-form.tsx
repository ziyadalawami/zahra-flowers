"use client";

import { Trash2Icon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { deleteProductAction, type ProductActionData } from "@/app/[locale]/admin/products/actions";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import { AdminNotice } from "./admin-notice";
import { SubmitButton } from "./submit-button";

type DeleteProductFormProps = { productId: string };

/**
 * Deletes a product in two steps, the same with and without JavaScript (specs/008-admin-panel
 * FR-014, research R10, R11). Its own form, below the product form, never nested in it.
 */
export function DeleteProductForm(props: DeleteProductFormProps) {
  // Cancel remounts the form to clear the confirmation (a link to the same page keeps state).
  const [resetKey, setResetKey] = useState(0);
  return <DeleteProductSteps key={resetKey} {...props} onCancel={() => setResetKey((key) => key + 1)} />;
}

function DeleteProductSteps({ productId, onCancel }: DeleteProductFormProps & { onCancel: () => void }) {
  const t = useTranslations("admin.products.delete");
  const tCommon = useTranslations("admin.common");
  const tProducts = useTranslations("admin.products");
  const locale = useLocale();
  const headingId = useId();
  const [state, formAction] = useActionState<AdminActionState<ProductActionData>, FormData>(
    deleteProductAction,
    INITIAL_ADMIN_ACTION_STATE,
  );
  const confirmHeadingRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.status === "confirm") confirmHeadingRef.current?.focus();
    else if (state.status !== "idle") noticeRef.current?.focus();
  }, [state]);

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productId" value={productId} />
    </>
  );

  if (state.status === "confirm" && state.data?.productName) {
    return (
      <section
        aria-labelledby={headingId}
        data-slot="delete-product-confirm"
        className="flex flex-col gap-4 rounded-lg border border-destructive/50 bg-card p-4 sm:p-6"
      >
        <h2 id={headingId} ref={confirmHeadingRef} tabIndex={-1} className="font-display text-2xl text-foreground">
          {t("confirmTitle")}
        </h2>
        <p className="text-foreground">{t("confirmBody", { name: state.data.productName })}</p>
        <form action={formAction} className="flex flex-wrap gap-3">
          {hidden}
          <SubmitButton name="intent" value="confirm" variant="destructive" pendingLabel={tCommon("confirming")}>
            {t("confirm")}
          </SubmitButton>
          <Button asChild variant="outline">
            <Link
              href={`/admin/products/${productId}`}
              onClick={(event) => {
                event.preventDefault();
                onCancel();
              }}
            >
              {tCommon("cancel")}
            </Link>
          </Button>
        </form>
      </section>
    );
  }

  const notice =
    state.status === "deleted"
      ? tProducts("gone")
      : state.status === "forbidden"
        ? tCommon("forbidden")
        : state.status === "error"
          ? tCommon("genericError")
          : null;

  return (
    <section
      aria-labelledby={headingId}
      data-slot="delete-product"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <h2 id={headingId} className="font-display text-2xl text-foreground">
        {t("title")}
      </h2>
      <p className="text-muted-foreground">{t("warning")}</p>
      {notice ? (
        <AdminNotice ref={noticeRef} tone="error">
          {notice}
        </AdminNotice>
      ) : null}
      <form action={formAction}>
        {hidden}
        <SubmitButton name="intent" value="review" variant="destructive" pendingLabel={tCommon("confirming")}>
          <Trash2Icon aria-hidden="true" strokeWidth={1.25} />
          {t("submit")}
        </SubmitButton>
      </form>
    </section>
  );
}
