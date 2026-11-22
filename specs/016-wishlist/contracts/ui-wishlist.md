# Contract: Wishlist UI

**Feature**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

All text comes from the `wishlist` namespace (plus `accountMenu.wishlist` and
`auth.login.reasons.wishlist`) in both `messages/en.json` and `messages/ar.json`. All layout uses
logical utilities. Icons are Lucide at `strokeWidth={1.25}`.

## `WishlistProvider` (client, `src/components/wishlist/wishlist-provider.tsx`)

It wraps the locale layout's children inside `CartProvider` (research R2, R9).

- **Exposes** (`useWishlist()`): `isSaved(slug): boolean`, `ready: boolean` (true once the saved
  set is known, or immediately for guests), `markSaved(slug)` and `markRemoved(slug)`.
- **Fetching**: it reads `GET /api/wishlist` when the session user is known and changes, on
  `pageshow` with `persisted`, and on `visibilitychange` to visible. Older answers are ignored,
  using the same request-id guard as `CartProvider`. A guest never fetches and gets an empty set.
- **Login notice**: on mount it reads `wishlist=full` from the URL, shows the `wishlistFull`
  notice and strips the parameter.

## `WishlistHeartForm` (client, `src/components/wishlist/wishlist-heart-form.tsx`)

**Props**: `productSlug`, `productName`, and `variant: "card" | "page"`.

| Aspect | Card | Page |
|--------|------|------|
| Placement | Absolute `top-2 end-2 z-10` over the photo, outside the product link. The stock badge is at `start-2` | Next to `AddToCartForm`, on the same row when it fits and wrapping below on narrow screens |
| Button | Round icon button, 44 × 44 px, `bg-card/80` with a backdrop blur, `ring` focus | `outline` `Button` `size="lg"` with icon and visible text: `wishlist.heart.saveLabel` / `wishlist.heart.savedLabel` |
| Accessible name | `wishlist.heart.save` / `wishlist.heart.remove` with `{name}` | Same (it overrides the visible text, so the product name is included) |

**Behaviour** (FR-002 to FR-007, research R3):
- **Shown state**: after hydration it comes from `isSaved(slug)`. Before hydration, or without
  JavaScript, it is an outline, or the last action's result after a post.
- **Markup**: the button has `aria-pressed={saved}`. The heart is filled (`fill-current
  text-primary`) when saved and an outline (`text-foreground`) when not. Colour and fill change
  in 150 ms.
- **Hidden fields**: `locale`, `productSlug`, `intent` (`remove` when shown as saved, otherwise
  `save`) and `returnTo` (the path, plus the query after hydration).
- **Pending**: the button is `disabled` and has `aria-busy`. The icon pulses unless
  `motion-reduce` applies.
- **Success** (hydrated): it calls `markSaved` or `markRemoved` and
  `showNotice({ kind: "wishlistSaved" | "wishlistRemoved", productName })`.
- **Error** (hydrated): the state is unchanged and it calls
  `showNotice({ kind: "wishlistError", error })`. `wishlistFull` gets its own message, which
  suggests removing products, with a link to `/wishlist`.
- **Not hydrated**: after a post, a `role="status"` line under the button gives the result
  (`wishlist.status.*`). The card variant shows it below the card's "Add to cart" form, so it
  never covers the photo.
- **Guests**: the outline heart posts normally, and the action redirects to the login page.

## Toast kinds added to `CartProvider` (research R9)

| Kind | Text | Action |
|------|------|--------|
| `wishlistSaved` | `wishlist.toast.saved` with `{name}` | Link "View wishlist" to `/wishlist` |
| `wishlistRemoved` | `wishlist.toast.removed` with `{name}` | None |
| `wishlistMoved` | `wishlist.toast.moved` with `{name}` | Link "View cart" to `/cart` |
| `wishlistFull` | `wishlist.errors.wishlistFull` | Link "View wishlist" |
| `wishlistError` | `wishlist.errors.{key}` | None |

## Wishlist page (`src/app/[locale]/wishlist/page.tsx`)

- **Heading block**: `PageSection` with the title `wishlist.title` and a count line
  `wishlist.count` (ICU plural, `{count}` formatted for the locale).
- **List**: `<ul data-slot="wishlist-list">` of `WishlistItem`, newest first. It is one column on
  phones and two from `md`.
- **Empty**: `WishlistEmpty`: `wishlist.empty.title`, `wishlist.empty.body` (which explains the
  heart), and a link `wishlist.empty.shop` to `/shop`.

### `WishlistItem` (server, `src/components/wishlist/wishlist-item.tsx`)

- `<li data-slot="wishlist-item" data-product-slug>` is a `Card` row:
  - the 4:5 main photo, 96 px wide on phones and 128 px from `sm`, linking to the product page;
  - the name, as a link;
  - the `Price`;
  - a `StockBadge` when sold out.
- **Actions**: `MoveToCartForm` and `RemoveFromWishlistForm`, side by side, wrapping on narrow
  screens.

### `MoveToCartForm` (client)

- **Form**: hidden `locale` and `productSlug`, and a `Button` labelled `wishlist.move` ("Move to
  cart"), whose `aria-label` comes from `wishlist.moveNamed` with `{name}`.
- **Sold out**: when `available` is false, the button is disabled and reads `catalog.outOfStock`
  (FR-014), like the cart button.
- **Pending**: a spinner, `wishlist.moving`, and a disabled button.
- **Success** (hydrated): `useCart().setTotalQuantity(totalQuantity)` and the `wishlistMoved`
  notice. The row disappears through `refresh()`.
- **Error** (hydrated): a `wishlistError` notice with the reason (FR-013). The row stays.
- **Not hydrated**: an inline status line, rendered by the refreshed page.

### `RemoveFromWishlistForm` (client)

- A `ghost` `Button` labelled `wishlist.remove`, with the `aria-label` `wishlist.removeNamed`.
  It removes at once, with no confirmation step, because saving again is one press.
- **Success**: the `wishlistRemoved` notice. The row disappears through `refresh()`.

## Account menu

"My wishlist" (`accountMenu.wishlist`, link to `/wishlist`, with `PendingLinkIndicator`) goes
after "My orders" in `AccountMenu` and in the mobile menu's account links (FR-010).

## Login page note

`auth.login.reasons.wishlist`: "Log in to save products to your wishlist." It has an Arabic
equivalent, and it is shown with the other reason notes.

## Message keys (both files)

```text
accountMenu.wishlist
auth.login.reasons.wishlist
wishlist.meta.title, wishlist.meta.description
wishlist.title, wishlist.count
wishlist.heart.save, wishlist.heart.remove, wishlist.heart.saveLabel, wishlist.heart.savedLabel
wishlist.status.saved, wishlist.status.removed
wishlist.move, wishlist.moveNamed, wishlist.moving
wishlist.remove, wishlist.removeNamed
wishlist.empty.title, wishlist.empty.body, wishlist.empty.shop
wishlist.toast.saved, wishlist.toast.removed, wishlist.toast.moved,
wishlist.toast.viewWishlist, wishlist.toast.viewCart
wishlist.errors.productNotFound, .wishlistFull, .outOfStock, .cartFull, .limitReached,
  .notSaved, .unexpected
```
