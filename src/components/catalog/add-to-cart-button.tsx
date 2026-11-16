"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * The product page's main action, visual only for now (specs/004-product-catalog FR-019,
 * research R13). Pressing it shows a short notice and does nothing else: no request, no
 * storage, no cart change. The cart feature replaces this component.
 */
export function AddToCartButton() {
  const t = useTranslations("product");
  const [noticeShown, setNoticeShown] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <Button type="button" size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => setNoticeShown(true)}>
        {t("addToCart")}
      </Button>
      <p role="status" data-slot="add-to-cart-notice" className="min-h-6 text-sm leading-6 text-muted-foreground">
        {noticeShown ? t("addToCartUnavailable") : null}
      </p>
    </div>
  );
}
