"use client";

import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CARE_TIP_MAX, MAX_CARE_TIPS, MIN_CARE_TIPS } from "@/lib/catalog/catalog-limits";
import { useHydrated } from "./use-hydrated";

type CareTipsFieldsProps = {
  en: readonly string[];
  ar: readonly string[];
  errorEn: string | null;
  errorAr: string | null;
};

/** Pairs to show with JavaScript: the filled ones plus one empty pair, at least one. */
function initialCount(en: readonly string[], ar: readonly string[]): number {
  let last = -1;
  for (let index = 0; index < MAX_CARE_TIPS; index += 1) {
    if ((en[index] ?? "").trim() || (ar[index] ?? "").trim()) last = index;
  }
  return Math.min(MAX_CARE_TIPS, Math.max(MIN_CARE_TIPS, last + 2));
}

/**
 * Numbered English/Arabic care-tip pairs (specs/008-admin-panel FR-008, contracts/ui-admin.md).
 * Without JavaScript all six pairs are in the page; with it, the filled pairs plus one empty pair
 * and an "Add tip" button. Empty pairs are dropped by the server.
 */
export function CareTipsFields({ en, ar, errorEn, errorAr }: CareTipsFieldsProps) {
  const t = useTranslations("admin.products.form");
  const hydrated = useHydrated();
  const [count, setCount] = useState(() => initialCount(en, ar));
  const shown = hydrated ? count : MAX_CARE_TIPS;
  const errorIdEn = "product-careTipsEn-error";
  const errorIdAr = "product-careTipsAr-error";

  return (
    <fieldset id="product-careTips" className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium text-foreground">{t("fields.careTips")}</legend>
      <p id="product-careTips-hint" className="text-sm text-muted-foreground">
        {t("hints.careTips", { min: MIN_CARE_TIPS, max: MAX_CARE_TIPS, length: CARE_TIP_MAX })}
      </p>
      <ol className="flex flex-col gap-4">
        {Array.from({ length: shown }, (_, index) => {
          const n = index + 1;
          const describedEn = ["product-careTips-hint", errorEn ? errorIdEn : null].filter(Boolean).join(" ");
          const describedAr = ["product-careTips-hint", errorAr ? errorIdAr : null].filter(Boolean).join(" ");
          return (
            <li key={index} data-slot="care-tip-pair" className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor={`product-careTipsEn-${index}`} className="text-sm text-foreground">
                  {t("fields.careTipEn", { n })}
                </label>
                <Input
                  id={`product-careTipsEn-${index}`}
                  name={`careTipsEn[${index}]`}
                  lang="en"
                  dir="ltr"
                  defaultValue={en[index] ?? ""}
                  maxLength={CARE_TIP_MAX * 2}
                  aria-invalid={errorEn ? true : undefined}
                  aria-describedby={describedEn}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`product-careTipsAr-${index}`} className="text-sm text-foreground">
                  {t("fields.careTipAr", { n })}
                </label>
                <Input
                  id={`product-careTipsAr-${index}`}
                  name={`careTipsAr[${index}]`}
                  lang="ar"
                  dir="rtl"
                  defaultValue={ar[index] ?? ""}
                  maxLength={CARE_TIP_MAX * 2}
                  aria-invalid={errorAr ? true : undefined}
                  aria-describedby={describedAr}
                />
              </div>
            </li>
          );
        })}
      </ol>
      {hydrated && count < MAX_CARE_TIPS ? (
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCount((value) => Math.min(MAX_CARE_TIPS, value + 1));
              requestAnimationFrame(() => document.getElementById(`product-careTipsEn-${count}`)?.focus());
            }}
          >
            <PlusIcon aria-hidden="true" strokeWidth={1.25} />
            {t("addTip")}
          </Button>
        </div>
      ) : null}
      {errorEn ? (
        <p id={errorIdEn} className="text-sm font-medium text-destructive">
          {errorEn}
        </p>
      ) : null}
      {errorAr ? (
        <p id={errorIdAr} className="text-sm font-medium text-destructive">
          {errorAr}
        </p>
      ) : null}
    </fieldset>
  );
}
