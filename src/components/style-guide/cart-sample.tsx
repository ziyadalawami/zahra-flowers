"use client";

import { useCart } from "@/components/cart/cart-provider";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { Button } from "@/components/ui/button";

type CartSampleProps = {
  productName: string;
  toastLabel: string;
  errorLabel: string;
};

/**
 * The cart pieces on the style guide (specs/006-shopping-cart T048): a quantity control that only
 * changes its field, and buttons that open the real cart notices with sample text. Nothing here
 * calls a Server Action.
 */
export function CartSample({ productName, toastLabel, errorLabel }: CartSampleProps) {
  const { showNotice } = useCart();
  return (
    <div className="flex flex-col gap-6">
      <QuantityStepper
        defaultValue={2}
        productName={productName}
        inputId="style-guide-quantity"
        submitOnChange={false}
        showLabel
      />
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => showNotice({ kind: "added", productName })}>
          {toastLabel}
        </Button>
        <Button variant="outline" onClick={() => showNotice({ kind: "error", error: "cartFull" })}>
          {errorLabel}
        </Button>
      </div>
    </div>
  );
}
