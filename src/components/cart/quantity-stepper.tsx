"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { MAX_QUANTITY_PER_PRODUCT, QUANTITY_INPUT_MAX_LENGTH, parseQuantity } from "@/lib/cart/cart-limits";
import { cn } from "@/lib/utils";

type QuantityStepperProps = {
  /** The quantity it starts from (on the cart page, the line's saved quantity). */
  defaultValue: number;
  productName: string;
  inputId: string;
  /**
   * Cart page: each button submits its target quantity (works without JavaScript), and a typed
   * value submits on blur or Enter. Product page: the buttons only change the field.
   */
  submitOnChange: boolean;
  /** Show the word "Quantity" above the control (product page). */
  showLabel?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
};

/** Cart page: how long after the last tap on + or - the quantity is saved (behaviour review 2026-12-01). */
const SETTLE_MS = 400;

const BUTTON_CLASSES =
  "press-icon inline-flex size-11 shrink-0 items-center justify-center text-foreground transition-colors duration-150 hover:bg-secondary hover:text-secondary-foreground disabled:pointer-events-none disabled:opacity-40";

/**
 * A quantity control: decrease, a short text field and increase (specs/006-shopping-cart research
 * R12, contracts/ui-cart.md "QuantityStepper"). A text field, not `type="number"`, so Arabic digits
 * and the server's error message behave the same in every browser. Limits are 1 and 10.
 *
 * The field starts from `defaultValue`; the cart page remounts it (a `key`) after each save, so
 * it shows the saved quantity again.
 *
 * Field names: on the product page the field is `quantity`. On the cart page the buttons carry
 * `quantity` and the field is `quantityInput`, so the button that was pressed always wins; a hidden
 * first submit button makes Enter in the field submit the typed value, not "decrease".
 *
 * On the cart page with JavaScript, + and - change the number at once and the quantity is saved
 * once the taps stop (`SETTLE_MS`), so three quick taps add three; each tap used to wait for the
 * server and the taps in between were lost (behaviour review 2026-12-01). The server still checks
 * the limits and stock, and the line shows its answer. A tap anywhere else sends a waiting save at
 * once, so leaving the cart never loses it. Without JavaScript each press submits.
 */
export function QuantityStepper({
  defaultValue,
  productName,
  inputId,
  submitOnChange,
  showLabel = false,
  disabled = false,
  invalid = false,
  className,
}: QuantityStepperProps) {
  const t = useTranslations("cart.quantity");
  const [value, setValue] = useState(String(defaultValue));
  const settleTimer = useRef<number | undefined>(undefined);
  // The save waiting for the taps to stop, so a tap anywhere else can send it at once.
  const pendingSave = useRef<(() => void) | null>(null);
  const stepperRef = useRef<HTMLDivElement>(null);

  // A tap on anything outside the stepper (a link, Checkout, another line) sends a waiting save
  // first. Next runs a page change after a save already under way, so the new quantity is saved
  // before the next page reads the cart.
  useEffect(() => {
    function sendNow(event: Event) {
      if (!pendingSave.current) return;
      if (event.target instanceof Node && stepperRef.current?.contains(event.target)) return;
      pendingSave.current();
    }
    document.addEventListener("click", sendNow, { capture: true });
    return () => {
      document.removeEventListener("click", sendNow, { capture: true });
      window.clearTimeout(settleTimer.current);
    };
  }, []);

  const current = parseQuantity(value) ?? defaultValue;
  const canDecrease = !disabled && current > 1;
  const canIncrease = !disabled && current < MAX_QUANTITY_PER_PRODUCT;

  function step(delta: number) {
    setValue(String(Math.min(MAX_QUANTITY_PER_PRODUCT, Math.max(1, current + delta))));
  }

  // Cart page: change the number now, save once the taps stop. The saved value is the field's.
  function stepAndSave(delta: number, event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    const form = event.currentTarget.form;
    const next = Math.min(MAX_QUANTITY_PER_PRODUCT, Math.max(1, current + delta));
    setValue(String(next));
    window.clearTimeout(settleTimer.current);
    const save = () => {
      window.clearTimeout(settleTimer.current);
      pendingSave.current = null;
      if (next !== defaultValue) form?.requestSubmit();
    };
    pendingSave.current = save;
    settleTimer.current = window.setTimeout(save, SETTLE_MS);
  }

  function submitTyped(input: HTMLInputElement) {
    if (input.value.trim() !== String(defaultValue)) {
      input.form?.requestSubmit();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setValue(String(defaultValue));
    }
  }

  return (
    <div ref={stepperRef} data-slot="quantity-stepper" className={cn("flex flex-col gap-2", className)}>
      {showLabel ? (
        <label htmlFor={inputId} className="label-text text-muted-foreground">
          {t("visibleLabel")}
        </label>
      ) : null}
      <div className="inline-flex w-fit items-stretch overflow-hidden rounded-md border border-input bg-card">
        {submitOnChange ? (
          // Implicit submission (Enter in the field) uses the first submit button: this one, with no value.
          <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only" disabled={disabled} />
        ) : null}
        <button
          type={submitOnChange ? "submit" : "button"}
          name={submitOnChange ? "quantity" : undefined}
          value={submitOnChange ? String(current - 1) : undefined}
          onClick={submitOnChange ? (event) => stepAndSave(-1, event) : () => step(-1)}
          disabled={!canDecrease}
          aria-label={t("decrease", { name: productName })}
          data-slot="quantity-decrease"
          className={BUTTON_CLASSES}
        >
          <MinusIcon aria-hidden="true" strokeWidth={1.25} className="size-5" />
        </button>
        <input
          id={inputId}
          name={submitOnChange ? "quantityInput" : "quantity"}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={QUANTITY_INPUT_MAX_LENGTH}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={submitOnChange ? (event) => submitTyped(event.currentTarget) : undefined}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={t("label", { name: productName })}
          data-slot="quantity-input"
          className="w-12 border-x border-input bg-transparent text-center text-base text-foreground tabular-nums aria-invalid:text-destructive"
        />
        <button
          type={submitOnChange ? "submit" : "button"}
          name={submitOnChange ? "quantity" : undefined}
          value={submitOnChange ? String(current + 1) : undefined}
          onClick={submitOnChange ? (event) => stepAndSave(1, event) : () => step(1)}
          disabled={!canIncrease}
          aria-label={t("increase", { name: productName })}
          data-slot="quantity-increase"
          className={BUTTON_CLASSES}
        >
          <PlusIcon aria-hidden="true" strokeWidth={1.25} className="size-5" />
        </button>
      </div>
    </div>
  );
}
