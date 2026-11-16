# Contract: Cart UI Components

New and changed components, their props, and the behaviour tests rely on. Visible text comes from
the message keys below, never from literals. Layout uses logical utilities only. Tests select
elements through the `data-slot` attributes named here.

## Shared logic

| Module | Exports |
|--------|---------|
| `src/lib/cart/cart-rules.ts` (pure, unit-tested) | `MAX_QUANTITY_PER_PRODUCT`, `MAX_CART_LINES`, `GUEST_CART_MAX_AGE_DAYS`, `quantitySchema`, `addQuantity`, `lineTotalMinor`, `cartTotalMinor`, `totalQuantity`, `formatBadgeCount`, `mergeCartLines` |
| `src/lib/cart/cart-store.ts` (server-only) | `resolveCartOwner()`, `readCart(owner)`, `readCartSummary(owner)`, `addItem({ owner, productSlug, quantity, newGuest })`, `setItemQuantity(owner, productSlug, quantity)`, `removeItem(owner, productSlug)`, `dismissNotices(owner)`, `mergeGuestCartIntoAccount(userId, guestToken)` |
| `src/lib/cart/guest-token.ts` (server-only) | `createGuestToken()`, `hashGuestToken(token)`, `CART_TOKEN_COOKIE`, cookie options |
| `src/lib/cart/localize-cart.ts` | `localizeCart(rows, locale)` → `CartView` (the only cart reader of `*En`/`*Ar`) |

## Provider and header

### `CartProvider` (client), in `src/app/[locale]/layout.tsx` inside `NextIntlClientProvider`

Holds `{ totalQuantity: number | null, setTotalQuantity, showNotice(notice) }` in context
(`useCart()`). Fetches `GET /api/cart` after hydration, when the session user id changes, on
`pageshow` with `persisted`, and on `visibilitychange` to visible (research R7). Renders the
toast provider and viewport (`data-slot="cart-toasts"`).

### `HeaderCartLink` (client), replaces the cart `Link` in `site-header.tsx`

`data-slot="header-cart"`. A link to `/cart` with the cart icon. When `totalQuantity > 0` it shows
a badge (`data-slot="cart-count"`, `aria-hidden`) with `formatBadgeCount` (number formatted for
the locale, "99+" above 99). The accessible name is `cart.headerLabel` with the count (ICU plural;
Arabic zero/one/two/few/many/other), or `nav.cart` when empty or unknown. Before the count loads,
no badge is shown and the link keeps its size (no layout shift).

## Adding

### `AddToCartForm` (client), `data-slot="add-to-cart"`

Props: `{ productSlug: string, productName: string, variant: "card" | "page" }`.
- A form posting `addToCartAction` via `useActionState`, with hidden `locale` and `productSlug` fields.
- `variant="page"`: a `QuantityStepper` (name `quantity`, default 1) and a large primary "Add to
  cart" button. `variant="card"`: only the outline button (adds 1).
- While pending: the button is disabled, `aria-busy`, and shows a spinner (FR-005).
- On success (hydrated): calls `setTotalQuantity` and `showNotice({ kind: "added" | "addedCapped",
  productName })`. On error: `showNotice({ kind: "error", key })`; the count is unchanged.
- Not hydrated (no JavaScript): renders the result inline in a `role="status"` paragraph
  (`data-slot="add-to-cart-status"`) with a link to the cart (FR-006).

Replaces `AddToCartButton` on the product page; `ProductCard` renders it with `variant="card"`.

### `ProductCard` (changed)

Becomes `<article data-slot="product-card">` containing the existing link (photo, name, price)
and then `AddToCartForm variant="card"` (research R11). Card slugs and selectors used by 004/005
tests (`product-card`, the link's `href`, `product-card-hover-photo`) keep working.

### Toasts: `src/components/ui/toast.tsx` (Radix Toast wrapper)

Exports `ToastProvider`, `ToastViewport`, `Toast`, `ToastTitle`, `ToastDescription`, `ToastAction`,
`ToastClose` (with a required `closeLabel` prop). Viewport: fixed, bottom, full width minus 16 px
gutters on phones; bottom inline end, 24 rem wide from `sm`. Duration 6000 ms. Variants `default`
and `destructive`. The added toast (`data-slot="cart-toast"`) shows `cart.toast.added` (or
`addedCapped`) with the product name and a `ToastAction` link "View cart" (`cart.toast.viewCart`).
New toasts replace the previous one rather than stacking.

## Cart page

### `CartPage` (server), `src/app/[locale]/cart/page.tsx`

Renders `PageSection` with `cart.title`, then:
- `CartNotices` (`data-slot="cart-notices"`): one `Alert` listing each notice
  (`productsRemoved` with a count, `mergeQuantityCapped`, `mergeLinesDropped`) and a "Dismiss"
  button (`data-slot="cart-notices-dismiss"`, `cart.notices.dismiss`) in a form posting
  `dismissCartNoticesAction`. Notices stay on every visit until dismissed;
- when there are lines: `CartLines` and `CartSummary` side by side from `lg` (lines first in
  reading order), stacked on phones;
- when empty: `CartEmpty` (`data-slot="cart-empty"`): `cart.empty.title`, `cart.empty.body` and a
  Button link to `/shop` (`cart.empty.shop`).

### `CartLine` (client), `data-slot="cart-line"`, `data-product-slug={slug}`

Photo (`next/image`, 4:5, 96 px wide), the name linking to `/products/{slug}`, the unit price
(`Price`, `data-slot="cart-unit-price"`), a `QuantityStepper` form posting
`setCartQuantityAction`, the line total (`Price`, `data-slot="cart-line-total"`) and a "Remove"
button form posting `removeCartItemAction` (`data-slot="cart-remove"`, accessible name
`cart.line.remove` with the product name). While either form is pending, the line has
`aria-busy="true"` and is dimmed. Errors show in the line (`data-slot="cart-line-error"`,
`role="alert"`). After a removal the line is gone, so the "removed" confirmation is a toast from
`CartProvider`; without JavaScript the re-rendered page simply no longer lists the product.

### `QuantityStepper` (client), `data-slot="quantity-stepper"`

Props: `{ name, defaultValue, productName, inputId, submitOnChange: boolean }`. Decrease button
(`cart.quantity.decrease` with the product name, disabled at 1), a text input (`inputMode`
numeric, `maxLength` 2, label `cart.quantity.label` with the product name) and an increase button
(`cart.quantity.increase`, disabled at 10). With `submitOnChange` (cart page) the buttons are
submit buttons carrying the target quantity (`name="quantity" value={n}`), and a typed value
submits on blur or Enter. Icons are Lucide `Minus`/`Plus` at `strokeWidth={1.25}`.

### `CartSummary` (server), `data-slot="cart-summary"`

The item count (`cart.summary.items`, ICU plural) and the total (`Price`,
`data-slot="cart-total"`). No checkout button, delivery, tax or discount rows (FR-008).

## Message keys (both `en.json` and `ar.json`)

- `cart.title`, `cart.description` (kept); `cart.body` removed.
- `cart.headerLabel` ("Cart, {count, plural, one {# item} other {# items}}").
- `cart.add`, `cart.adding`, `cart.toast.added` ("{name} added to your cart"),
  `cart.toast.addedCapped` ("You already have the most of {name} you can add (10)."),
  `cart.toast.viewCart`, `cart.toast.close`, `cart.toast.removed` ("{name} removed").
- `cart.quantity.label`, `cart.quantity.decrease`, `cart.quantity.increase`.
- `cart.line.remove`, `cart.line.unitPrice`, `cart.line.lineTotal`.
- `cart.summary.title`, `cart.summary.items`, `cart.summary.total`.
- `cart.empty.title`, `cart.empty.body`, `cart.empty.shop`.
- `cart.notices.productsRemoved` (plural), `cart.notices.mergeQuantityCapped`,
  `cart.notices.mergeLinesDropped`, `cart.notices.dismiss`.
- `cart.errors.invalidQuantity` ("Choose a whole number from 1 to 10."),
  `cart.errors.productNotFound`, `cart.errors.cartFull` ("Your cart can hold up to 50 different
  products. Remove one to add another."), `cart.errors.tooManyCarts` ("Too many new carts were
  started from this connection. Please try again in an hour."), `cart.errors.unexpected` ("Something went wrong and
  your cart was not changed. Please try again.").
- `product.addToCart` and `product.addToCartUnavailable` are removed (replaced by `cart.add`).

## Style guide

`/style-guide` gains a "Cart" section (`styleGuide.sections.cart`) showing a `QuantityStepper`, a
static `CartLine` look-alike with sample data, and a toast sample button, in both languages.
