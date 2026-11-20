# Contract: Stock UI

**Feature**: `011-product-inventory`. `Badge` is new in `src/components/ui/badge.tsx`: the
shadcn/ui copy (only `class-variance-authority`, already installed), with `muted`, `warning` and
`destructive-outline` variants. Every piece is mobile-first, RTL-safe (logical utilities
only), uses theme tokens and `src/components/ui/`, and works without JavaScript. Every new piece
is added to `/style-guide`.

## Out-of-stock badge (`src/components/catalog/stock-badge.tsx`, Server Component)

- A `Badge` with the muted tone (not destructive: it isn't an error) and the `label-caps` text
  "Out of stock".
- On a card, it sits over the photo's top-start corner. It is announced as part of the card's
  product link text (a visually hidden suffix), so screen readers hear "Sunset Tulips, out of
  stock".
- On the product page, it sits next to the price.

## AddToCartForm (`src/components/cart/add-to-cart-form.tsx`)

- New prop `available: boolean`. When it is false:
  - The button stays the same size, shows "Out of stock", and has `aria-disabled="true"` and
    `disabled`.
  - On the `page` variant the quantity stepper is not rendered.
  - The form stays, so the layout doesn't jump. A post would be refused anyway.
- When it is true, it behaves as before. A capped add shows "Only N available. Your cart now has
  N." in the existing inline result or toast.

## Cart line (`src/components/cart/cart-line.tsx`)

| Availability | Shown |
|---|---|
| `ok` | as today |
| `short` | A warning line under the name: "Only N available" (warning tone, theme tokens), plus a `Button` (secondary, small) "Change to N", a form posting `fitCartLineAction`. The stepper stays. |
| `outOfStock` | "Out of stock" on the line. The stepper is hidden, Remove stays, and the line is dimmed (`opacity-70`, not color alone). |

The message is linked to the line by `aria-describedby`, and changes are announced through the
existing cart live region.

## Cart summary (`src/components/cart/cart-summary.tsx`)

- When `needsAttention` is true:
  - an `Alert` (warning) "Some items need your attention before checkout";
  - the Checkout link is replaced by disabled text, a `Button` with `aria-disabled` that is not a
    link.
- `?notice=stockChanged` adds a top `Alert` (warning): "Some items sold out or ran low while you
  were checking out. Please review your cart."

## Admin product form (`src/components/admin/product-form.tsx`)

- **Create**: a "Stock" `Input` (`inputMode="numeric"`, required) with the hint "How many you can
  sell now".
- **Edit**:
  - read-only text "In stock: N";
  - a "Change stock by" `Input` (`inputMode="text"`, so a sign can be typed on phones) with the
    hint "For example +12 after a delivery, or -3 for wilted flowers";
  - the field error shows the current stock.
- The fields sit in their own fieldset after "Price".

## Admin product table and filters

- Stock column (end-aligned number), plus a `Badge` "Low stock" (warning) or "Out of stock"
  (destructive outline) beside the name.
- The filter form gains a native `<select name="stock">`: All / Low stock / Out of stock. It is
  submitted by the existing "Apply" button, which works without JavaScript.

## Admin overview stock panel

- A `Card` with two links: "N out of stock" and "N low stock" (ICU plural), each with
  `PendingLinkIndicator`. When both are 0: "All products are in stock" with no links.

## Order status confirmation (`order-status-form.tsx`)

- In the confirm step, one more sentence from `stockEffect`:
  - "The items will be returned to stock."
  - "The items will be taken from stock again."
  - "The items won't be returned to stock, because this order was delivered."
  - nothing for `none` between Pending and Delivered.
- A `stockShort` result shows a destructive `Alert` naming the products.
