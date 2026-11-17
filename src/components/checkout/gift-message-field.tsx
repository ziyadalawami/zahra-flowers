"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { countCodePoints, GIFT_MESSAGE_MAX } from "@/lib/checkout/checkout-schema";
import { cn } from "@/lib/utils";
import { FieldError, type FieldState } from "./field-parts";

/** Screen readers hear the count only this close to the limit, so typing isn't interrupted. */
const ANNOUNCE_WITHIN = 20;

/**
 * The optional gift message (specs/007-checkout US4, FR-013a, research R8). The counter is always
 * visible and counts characters as the server does (code points, so an emoji is one). There is no
 * `maxLength`, which would count UTF-16 units; the server rejects longer text and keeps it.
 */
export function GiftMessageField({ field }: { field: FieldState }) {
  const t = useTranslations("checkout.gift");
  const [length, setLength] = useState(() => countCodePoints(field.defaultValue));
  const remaining = GIFT_MESSAGE_MAX - length;
  const hintId = `${field.id}-hint`;
  const counterId = `${field.id}-counter`;
  const counterText = t("remaining", { count: Math.max(remaining, 0) });

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={field.id}>{t("label")}</Label>
      <Textarea
        id={field.id}
        name="giftMessage"
        dir="auto"
        rows={4}
        defaultValue={field.defaultValue}
        onChange={(event) => setLength(countCodePoints(event.target.value))}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={[hintId, counterId, field.error ? field.errorId : undefined].filter(Boolean).join(" ")}
      />
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <p id={hintId} className="text-sm text-muted-foreground">
          {t("hint")}
        </p>
        <p
          id={counterId}
          data-slot="gift-counter"
          className={cn("text-sm tabular-nums", remaining < 0 ? "font-medium text-destructive" : "text-muted-foreground")}
        >
          {counterText}
        </p>
      </div>
      <p data-slot="gift-counter-live" aria-live="polite" className="sr-only">
        {remaining <= ANNOUNCE_WITHIN ? counterText : ""}
      </p>
      <FieldError id={field.errorId} error={field.error} />
    </div>
  );
}
