"use client";

import { useFormatter, useTranslations } from "next-intl";
import { CartIcon } from "@/components/icons/cart-icon";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { formatBadgeCount } from "@/lib/cart/cart-rules";
import { formatCount } from "@/lib/locale-format";
import { useCart } from "./cart-provider";

/**
 * The header's cart link with the item count (specs/006-shopping-cart US3, FR-021–FR-023,
 * contracts/ui-cart.md "HeaderCartLink"). The count is the total quantity, read in the browser by
 * `CartProvider`, so every page stays static. The link's name is screen-reader text with the count
 * (an `aria-label` would not contain the badge's "99+" or Arabic plural wording); the badge itself
 * is hidden from assistive tech. The box never changes size, so nothing shifts when the
 * count arrives.
 */
export function HeaderCartLink() {
  const t = useTranslations();
  const format = useFormatter();
  const { totalQuantity } = useCart();
  const total = totalQuantity ?? 0;
  const badge = formatBadgeCount(total, (value) => formatCount(format, value));

  return (
    <Link
      href="/cart"
      data-slot="header-cart"
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:text-primary"
    >
      <CartIcon className="size-6" />
      {/* The link's name, with the count. The badge repeats it visually and is hidden from assistive tech. */}
      <span className="sr-only">{total > 0 ? t("cart.headerLabel", { count: total }) : t("nav.cart")}</span>
      {badge ? (
        <span
          data-slot="cart-count"
          aria-hidden="true"
          className="absolute -end-0.5 top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-medium text-primary-foreground tabular-nums"
        >
          {badge}
        </span>
      ) : null}
      {/* The cart page is read on every request; this shows while it loads (constitution III). */}
      <PendingLinkIndicator />
    </Link>
  );
}
