"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { CartIcon } from "@/components/icons/cart-icon";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { formatBadgeCount } from "@/lib/cart/badge-count";
import { formatCount } from "@/lib/locale-format";
import { useCart } from "./cart-provider";

/**
 * The header's cart link with the item count (specs/006-shopping-cart US3, FR-021–FR-023,
 * contracts/ui-cart.md "HeaderCartLink"). The count is the total quantity, read in the browser by
 * `CartProvider`, so every page stays static. The link's name is screen-reader text with the count
 * (an `aria-label` would not contain the badge's "99+" or Arabic plural wording); the badge itself
 * is hidden from assistive tech. The box never changes size, so nothing shifts when the
 * count arrives.
 *
 * When the count changes (design-motion 2026-11-29, "roll"), the numbers roll like a counter:
 * going up, the old number slides up and out as the new one rises in, and the first item grows the
 * badge in; going down, a quicker roll the other way, and at zero the badge fades away. Not when
 * the count first arrives from the server. The old number is drawn by CSS from `data-from`, so
 * the badge's text is always just the current count (globals.css, "Cart count").
 */
type CountRoll = { key: number; kind: "first" | "up" | "down" | "leave"; from: string | null };

export function HeaderCartLink() {
  const t = useTranslations();
  const format = useFormatter();
  const { totalQuantity } = useCart();
  const total = totalQuantity ?? 0;
  const badge = formatBadgeCount(total, (value) => formatCount(format, value));

  // Each change of the count remounts the badge (a new key), so its animation runs again. At
  // zero the old badge stays until its fade ends.
  const [lastTotal, setLastTotal] = useState(totalQuantity);
  const [roll, setRoll] = useState<CountRoll | null>(null);
  if (totalQuantity !== lastTotal) {
    setLastTotal(totalQuantity);
    if (typeof lastTotal === "number" && typeof totalQuantity === "number") {
      const key = (roll?.key ?? 0) + 1;
      const from = formatBadgeCount(lastTotal, (value) => formatCount(format, value)) || null;
      if (totalQuantity === 0) setRoll(from ? { key, kind: "leave", from } : null);
      else if (from === badge) setRoll(null);
      else if (!from) setRoll({ key, kind: "first", from: null });
      else setRoll({ key, kind: totalQuantity > lastTotal ? "up" : "down", from });
    } else {
      setRoll(null);
    }
  }
  const shown = badge || (roll?.kind === "leave" ? roll.from : null);

  return (
    <Link
      href="/cart"
      data-slot="header-cart"
      className="press-icon relative inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:text-primary"
    >
      <CartIcon className="size-6" />
      {/* The link's name, with the count. The badge repeats it visually and is hidden from assistive tech. */}
      <span className="sr-only">{total > 0 ? t("cart.headerLabel", { count: total }) : t("nav.cart")}</span>
      {shown ? (
        <span
          key={roll?.key ?? 0}
          data-slot="cart-count"
          data-roll={roll?.kind}
          data-from={roll?.kind === "up" || roll?.kind === "down" ? (roll.from ?? undefined) : undefined}
          onAnimationEnd={(event) => {
            if (roll?.kind === "leave" && event.target === event.currentTarget) setRoll(null);
          }}
          aria-hidden="true"
          className="absolute -end-0.5 top-0.5 inline-grid h-5 min-w-5 place-items-center overflow-hidden rounded-full bg-primary px-1 text-xs leading-none font-medium text-primary-foreground tabular-nums"
        >
          <span>{shown}</span>
        </span>
      ) : null}
      {/* The cart page is read on every request; this shows while it loads (constitution III). */}
      <PendingLinkIndicator />
    </Link>
  );
}
