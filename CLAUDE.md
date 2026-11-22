# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project Overview

A bilingual flower store: English and Arabic, with full right-to-left (RTL) support for Arabic. Fourteen features exist:

- **Site foundation** (`specs/001-site-foundation/`): locale routing, a shared header and footer, a language switch, and placeholder pages for home, shop, about, contact and cart.
- **Customer accounts** (`specs/002-user-auth/`): sign-up with email verification, login and logout, password reset, login throttling, and a header account menu. Data lives in PostgreSQL through Prisma; auth is Better Auth; emails go through Resend in production.
- **Design system** (`specs/003-design-system/`): the "garden" theme, shadcn/ui components, a home hero photo slider (each slide carries its own text; slides not showing are `inert`), a garden illustration in the footer, and a `/style-guide` page (not indexed, not in the navigation).
- **Product catalog** (`specs/004-product-catalog/`): four categories, a shop page with category pages, product pages with a photo gallery and "flower info" (scent, meaning, care tips, how long it lasts), all in both languages, plus seeded sample products.

- **Shop discovery** (`specs/005-shop-discovery/`): eight general, non-religious occasions (many-to-many with products) with an overview page and one page each, each with its own garden illustration; name search in both languages from the header; shop filters for occasion, color and price range (instant on desktop, a "Show N products" sheet on phones, a plain GET form without JavaScript); and a home page with the hero slider, featured bouquets and shop by occasion.

- **Shopping cart** (`specs/006-shopping-cart/`): "Add to cart" on product cards and product pages with a short notice, a cart page (change quantity, remove, prices and total, empty state), an item count on the header's cart icon, guest carts kept by a cookie, account carts, and the guest cart merged into the account at login.

- **Checkout and orders** (`specs/007-checkout/`): logged-in customers check out with cash on delivery. They enter the recipient (who may be someone else), address, a delivery date from a calendar and an optional gift message, review a summary, tick a cash-on-delivery confirmation and place the order. The order is saved as pending and the cart is emptied. There is an order page and a read-only "My orders" list in the account menu.

- **Admin panel** (`specs/008-admin-panel/`): staff accounts (`isAdmin`, granted by a script) manage orders (list, filter, search by number, change status with a two-step confirmation), products (list, search, add, edit, delete, photos uploaded in the browser), and the names and descriptions of the fixed categories and occasions. Every page works in both languages and without JavaScript.

- **User profile** (`specs/009-user-profile/`): a "My account" page (first item in the account menu) where customers edit their name and an optional phone, keep up to 10 saved addresses (add, edit, delete with confirmation, one default), and change their password (current password required; other devices are logged out and a "password changed" email is sent). At checkout they pick a saved address or enter a new one, optionally saving it. Email changes, account deletion and social login are out of scope.

- **Product extras** (`specs/010-product-extras/`): sorting (recommended, price up or down, newest, most popular) and pagination (24 per page) on the shop, category, search and occasion pages; a product gallery that swipes on phones, with thumbnails, previous/next buttons and arrow keys; and staff choose each product's main and hover photos and can upload several photos at once. 360° views and videos are out of scope.

- **Product inventory** (`specs/011-product-inventory/`): each product has a stock count (0–9999). Staff set a starting stock on new products and change it by a signed amount ("+12", "-3") applied when saving. Sold-out products show an "Out of stock" label and can't be added; cart quantities are capped at the stock; placing an order takes its units, cancelling a pending order returns them, and a delivered order's units never come back. The admin overview and product list show low (5 or fewer) and sold-out products. Variants and suppliers are out of scope.

- **Delivery slots and fee** (`specs/012-delivery-slots-fee/`): customers choose Morning, Afternoon or Evening at checkout. Each slot has a daily capacity, and full slots, switched-off slots and fully booked days can't be chosen. Same-day slots close 2 hours before they start. One delivery fee (0 shows "Free delivery") appears on the cart, the review and the order, and is stored with the order. Staff edit the slot times, capacities and the fee at `/admin/delivery`, see the next 7 days' bookings, and filter the order list by delivery date and slot. Fees per area, couriers and live tracking are out of scope.

- **Order tracking and cancellation** (`specs/013-order-tracking-cancel/`): five statuses (Pending, Preparing, Out for delivery, Delivered, Cancelled). Staff move an order between any two, and the customer's order page shows a timeline of Placed, Preparing, Out for delivery and Delivered with the time each was reached. While an order is Pending, the customer can cancel it after a confirmation, which returns its items to stock and frees its slot. Only cancelling a Pending order returns stock. The 5-orders limit counts every open order (Pending, Preparing, Out for delivery). Emails and refunds are out of scope.

- **Order emails** (`specs/014-order-emails/`): a confirmation email when an order is placed (items, prices, fee, total, cash on delivery, recipient, address, date and slot, gift message) and one email per status change, worded per status and by who cancelled. Emails use the language of the page the order was placed from. Staff can untick "Notify the customer by email" when changing a status. Every store email, including the three account emails, shares one branded layout with the Zahra logo. SMS, newsletters, marketing emails and retries are out of scope.

There is no online payment yet, and no coupons.

## Architecture

- **Locale routing.** Every URL starts with `/en` (default, LTR) or `/ar` (RTL), set by `localePrefix: "always"` in `src/i18n/routing.ts`. `src/proxy.ts` (Next 16's replacement for `middleware.ts`) wraps next-intl's middleware and changes two things:
  - It removes `Accept-Language`, so a URL without a prefix redirects to the remembered `NEXT_LOCALE` cookie, or to English if there is none. The browser language is never used.
  - It removes any `NEXT_LOCALE` Set-Cookie header, so opening a shared `/en/...` or `/ar/...` link doesn't change the saved choice. Only `LanguageSwitch` (a next-intl `Link` with `locale`) writes that cookie.
- **Auth** (`src/lib/auth/`, research and contracts in `specs/002-user-auth/`):
  - Better Auth is configured in `auth.ts` (Prisma adapter, 30-day sessions that are never extended, required email verification). Its email callbacks send the emails and record throttle events.
  - Forms submit to **Server Actions** next to their pages, not to Better Auth's HTTP API. Each action validates with Zod (`schemas.ts`, errors are translation keys), checks throttling (`throttle-store.ts`), calls `auth.api.*` inside `runWithEmailLocale` so emails use the page's language, and returns an `ActionState` stamped by `withNonce`.
  - `src/app/api/auth/[...all]/route.ts` is an allowlist: only `GET get-session` (trimmed to public fields) and `POST sign-out` are served; everything else is 404.
  - The header reads the session in the browser (`useSession` in `header-account.tsx`), so pages stay static. Auth pages are dynamic and live in the `src/app/[locale]/(auth)/` route group.
  - Never reveal whether an email has an account (FR-035): same answers, and the same 60-second email wait, for every address. Logs (`log.ts`) carry user ids or HMAC email keys, never emails, passwords or tokens.
- **Catalog** (`src/lib/catalog/`, `src/components/catalog/`, contracts in `specs/004-product-catalog/`):
  - Routes: `/shop` (all products), `/shop/{categorySlug}`, `/products/{productSlug}`. The Shop nav item is also current under `/products` (`alsoActiveUnder` in `nav-items.ts`).
  - These pages are prerendered from the database and refreshed every five minutes (`revalidate = 300`, `generateStaticParams`), so **`npm run build` needs the database running and migrated**. A product added later is rendered on its first visit. Don't add `loading.tsx` to these routes: it hides the prerendered content until JavaScript runs and turns unknown slugs into status-200 pages (004 research R15).
  - `queries.ts` (server-only) reads Prisma rows; `localize.ts` turns bilingual rows (`nameEn`/`nameAr`, …) into one-language views. Only `localize.ts` reads `*En`/`*Ar` fields, and there is no fallback to the other language.
  - Sample data is in `prisma/seed-data/`, validated by `product-schema.ts` and loaded by `prisma/seed.ts` (safe to run again; it updates by slug). The seed is **create-only** (008 research R15): it adds missing categories and occasions and, only when the store has no products, the sample products. It never overwrites rows, so admin edits survive. Deployments do not seed: after the first production deploy, run `npm run db:seed` once with `DATABASE_URL` pointing at the production database. To reset a development catalog to the samples, run `DELETE FROM products;` in psql and seed again (see `specs/008-admin-panel/quickstart.md`).
  - Photos (010 research R1): the main photo is position 1; the hover photo is the one row with `product_images.is_hover` (a partial unique index `product_images_one_hover` and the CHECK `product_images_hover_not_main`, both added by hand to the migration). Card reads load only those two (`CARD_IMAGES` in `queries.ts`).
  - The product gallery (`product-gallery.tsx`, 010 research R4) is a native CSS scroll-snap strip: swiping, stopping at the ends, RTL and the arrow keys come from the browser; thumbnails are `#photo-n` links, so it works without JavaScript. After hydration an `IntersectionObserver` tracks the current photo and previous/next buttons appear.
  - Sample product photos are files in `public/images/products/{slug}-{n}.jpg` (4:5, 1600 x 2000), because database rows point at them by path. Photos uploaded in the admin panel live in the database and are served from `/media/products/{id}.jpg` (see **Admin panel**). The card's second photo appears on hover or focus with CSS only and is `display: none` on devices that cannot hover.
  - Product cards are an `<article>` holding the product link and an `AddToCartForm` (a button can't sit inside a link).
  - Stock (011): `products.stock` (CHECK `products_stock_range`, 0–9999). The pure rules (`LOW_STOCK_THRESHOLD` 5, `stockLevel`, `findStockShortages`) are in `stock-rules.ts`; locked stock writes shared by checkout and the admin panel are in `stock-store.ts` (`takeStock`, `releaseStock`). Customer views only get `inStock: boolean`, never the count; the one exception is a cart line above the stock ("Only N available"). Sold-out products stay in listings, sorting and counts, with `StockBadge`; the `catalog` tag is expired only when a product sells out or comes back.
- **Discovery** (contracts in `specs/005-shop-discovery/`):
  - Routes: `/occasions` (prerendered), `/occasions/{occasionSlug}`, and the query string of the shop and occasion pages: `q`, repeated `occasion` and `color`, `min`, `max` (whole amounts in the store currency), `sort` (`price-asc`, `price-desc`, `newest`, `popular`; the default `recommended` is left out) and `page` (24 products a page).
  - The shop and occasion pages read `searchParams`, so they are dynamic; their database reads go through `unstable_cache` (tag `catalog`, 300 s) in `queries.ts`. `loadListing` (`shop-page.ts`) filters, sorts (`shop-sort.ts`) and slices (`pagination.ts`) in memory and localizes only the page shown; a page past the end redirects to the last page. A filtered, searched, sorted or paged view is `noindex, follow` with a canonical link to the plain path (`isIndexableView`).
  - `sort` is part of `ShopQuery`, so every link builder keeps it; `page` is separate, so a filter, sort or category change returns to page 1. Page numbers use Western digits in both languages, like prices.
  - "Most popular" counts units in non-cancelled orders of the last 90 days (`getPopularity`, cached 1 h with tag `popularity`, expired by `updateTag("popularity")` when an order is placed and when staff change a status).
  - `shop-query.ts` is the single parser and matcher (`parseShopQuery`, `matchesShopQuery`), used by the server and by the phone sheet's live count. Search matches product names only, through `normalizeSearchText` (case, Arabic diacritics and letter forms). Invalid values are ignored; an invalid price is shown back with an error.
  - `ShopResultsShell` shares one pending state between the filters and the results; links show `PendingLinkIndicator` while the next page loads. `LanguageSwitch` and the category links keep the query.
  - Occasion slugs (`occasions.ts`) and colors (`colors.ts`, the only place with swatch hex values) are fixed lists; each occasion has an illustration in `src/components/decor/occasions/`, and `catalog-seed.test.ts` checks the registry is complete. Occasion rules (no religious occasions, no birthdays) are checked by `content-rules.test.ts`.
- **Cart** (`src/lib/cart/`, `src/components/cart/`, contracts in `specs/006-shopping-cart/`):
  - Tables `carts` (one owner: `userId` or `guestTokenHash`, enforced by a CHECK) and `cart_items` (one line per product, quantity 1–10 by a CHECK; `productId` becomes null when a product is deleted, and such lines are hidden and announced on the cart page until dismissed).
  - Guests are identified by the HttpOnly `cart_token` cookie (32 random bytes); only its SHA-256 hash is stored (`guest-token.ts`). A logged-in session always wins over the cookie (`resolveCartOwner`). Guest carts expire after 30 days without changes; one IP (keyed hash) can start at most 30 guest carts an hour.
  - Pages stay static: `CartProvider` (in the locale layout) reads the count from `GET /api/cart` in the browser, refetches it when the user changes, on back/forward and when the tab becomes visible, and shows one Radix Toast at a time. Only `/cart` is dynamic. It has no `loading.tsx` (the streamed content would never appear without JavaScript, as in 004 research R15); the header cart link shows `PendingLinkIndicator` instead.
  - Changes go through Server Actions in `src/app/[locale]/cart/actions.ts`. Forms send a hidden `locale` field and the product slug; **don't bind Server Actions with `.bind()` in client components**: on a no-JavaScript post React's server renderer then suspends forever and pins a CPU core.
  - Reads never write. Limits and pure rules (10 per product, 50 lines, totals, badge "99+", the login merge) are in `cart-rules.ts`, tested in `cart-rules.test.ts`. Adding uses one parameterized `INSERT … ON CONFLICT` capped with `LEAST`.
  - Stock (011 research R5, R6): every write caps a line at `maxCartQuantity(stock)` (`min(stock, 10)`) and never lowers a line by itself; an out-of-stock product is refused (`outOfStock`). `localizeCart` marks each line `ok`, `short` or `outOfStock` and sets `needsAttention`; the cart page then shows "Only N available" with "Change to N" (`fitCartLineAction`, which reads the stock again) or "Out of stock" (Remove only), and disables Checkout. `/checkout` and `/checkout/review` redirect to `/cart` while it needs attention.
  - The login action merges the guest cart into the account (`mergeGuestCartIntoAccount`) and deletes the cookie only after the merge succeeds.
  - `tests/e2e/cart-limits.spec.ts` creates temporary products, so it runs in the serial `catalog-mutating` Playwright project (with the admin product, admin photo, catalog-text, no-JS and shop pagination specs) after all other specs.
- **Checkout and orders** (`src/lib/checkout/`, `src/components/checkout/`, `src/components/orders/`, contracts in `specs/007-checkout/`):
  - Routes: `/checkout` (details form), `/checkout/review` (summary and Place order), `/orders` (My orders) and `/orders/{orderNumber}`. All are dynamic and `noindex`, and none has a `loading.tsx`: every link into them shows `PendingLinkIndicator` (research R11). Guests are redirected to `/login?next=…&reason=checkout|orders`, and the login page shows a note for the reason.
  - The details form saves a `checkout_drafts` row (one per user, ignored and swept after 24 hours) and redirects to the review page. The draft's `checkoutKey` is created once and kept across edits, so every tab reviewing it places the same order.
  - Delivery dates come from `deliveryWindow(now, timeZone, slots)` (`delivery-date.ts`) in the store's time zone (`STORE_TIME_ZONE`): today while any offered slot is still bookable, otherwise tomorrow, up to 60 days ahead. Dates are stored as calendar dates (`@db.Date`, midnight UTC) and checked again when saving and when placing. Without JavaScript the form uses a native date input; with it, a react-day-picker `Calendar` in a `Popover`.
  - Slots (012): `delivery_slots` (three fixed rows, `DeliverySlotKey` MORNING/AFTERNOON/EVENING, times in minutes after midnight in store time, multiples of 30, capacity 0–999, `enabled`) and the single-row `delivery_settings` (`fee_minor`, `version`); the migration inserts them. The pure rules are in `delivery-slots.ts`: `SAME_DAY_LEAD_MINUTES` (120, replacing the old 2 pm cut-off), `slotStatus` (off > tooLate > full > available), `dayStatus` and `availabilityMap`. Bookings are counted from non-cancelled orders, never stored (`readBookingCounts` in `delivery-store.ts`, never cached). The checkout page sends the whole window's availability map to the form, so the calendar disables full and closed days and the native slot radios follow the chosen date; the details action checks again (`dateFull`, `slotFull`, `slotOff`, `slotTooLate`). `orderTotals` (`order-pricing.ts`) is the only place prices are added up.
  - `placeOrder` (`order-store.ts`) is one transaction: it locks the user row (`SELECT … FOR UPDATE`), returns the existing order for a repeated `checkoutKey`, checks the draft (it must have a slot), the date and the limits, then locks `delivery_settings` `FOR SHARE` and the slot row `FOR UPDATE` (lock order is always user → settings → slot → products), counts the slot's bookings (`slotUnavailable` with a reason writes nothing; the action clears the draft's slot and redirects to `/checkout?notice=slotFull|slotOff|slotTooLate`), compares the hidden `reviewedLines` snapshot (lines, total with the fee, and `delivery`: fee and slot times) with the live values (compared only, never charged; a change returns `cartChanged` with `feeChanged`/`slotTimesChanged` and the summary refreshes), then locks the cart's product rows in id order and takes their stock (`takeStock`), copies names, prices, subtotal, fee, total, slot and slot times into `orders`/`order_items` (CHECKs `orders_total_parts`, `orders_slot_complete`), empties the cart and deletes the draft. Too little stock returns `stockShort`, writes nothing, and the action redirects to `/cart?notice=stockChanged` (the draft is kept).
  - Limits: at most 5 open orders (`MAX_OPEN_ORDERS`: Pending, Preparing, Out for delivery, `OPEN_ORDER_STATUSES`) per customer and 10 orders per store day (`order-rules.ts`), shown as a notice instead of the form. The refusal reason is still called `pendingLimit`.
  - Order numbers are 8 Crockford Base32 characters, shown as `XXXX-XXXX`. An order page that isn't the viewer's (or has no session) is a 404, the same as an unknown number.
  - Statuses (013) are `PENDING`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED` and `CANCELLED`, in that order in the enum. Checkout only creates `PENDING`; staff change the status in the admin panel; customers can only cancel their own Pending order. Orders from before 012 have no slot and a fee of 0.
  - Status rules shared by the storefront and the admin panel are pure in `order-status.ts` (`ORDER_STATUSES`, `OPEN_ORDER_STATUSES`, `orderStatusKey` with camelCase message keys, `stockEffect`, `cancelStockNote`, `canCustomerCancel`, `buildOrderTimeline`). Every status write goes through `applyStatusChange` (`order-status-store.ts`): a guarded `updateMany` on the expected status (plus the user for customers), the stock move and an `order_status_changes` row with its `actor` (`STAFF` or `CUSTOMER`), in one transaction, so a customer cancel and a staff change can't both succeed (013 research R4).
  - `orders.stock_held` says whether the order's units are out of stock now. `stockEffect` (011 research R7, 013 clarification): only Pending → Cancelled releases them; Preparing, Out for delivery or Delivered → Cancelled doesn't; Cancelled → any other status takes them again unless they were never returned (refused with `stockShort`, rolling the status back); moves among the four other statuses change nothing. The confirmation step says which (`stockNoRestock` names the old status).
  - Customer timeline and cancel (013): the order page reads the status changes (`readOrderForOwner`) and `localizeOrderTimeline` builds the four steps (`OrderTimeline`, `aria-current="step"` on the current one, times in `STORE_TIME_ZONE`); customers see "Cancelled by you" or "by the store", never an admin's name. `CancelOrderForm` posts to `cancelOrderAction` (`orders/[orderNumber]/actions.ts`) with `intent=review|confirm|keep`; a confirm always redirects to `/orders/{n}?notice=cancelled|alreadyCancelled|notCancellable`. Preparing and Out for delivery orders show a "can no longer be cancelled online" note with a contact link instead.
  - Logs (`log.ts`) carry ids, order numbers and statuses only, never names, phones, addresses or gift messages.
- **Admin panel** (`src/lib/admin/`, `src/components/admin/`, contracts in `specs/008-admin-panel/`):
  - Routes under `/admin`: `/admin` (overview), `/admin/orders` and `/admin/orders/{orderNumber}`, `/admin/products`, `/admin/products/new` and `/admin/products/{id}`, `/admin/categories[/{id}]`, `/admin/occasions[/{id}]`. All are dynamic and `noindex, nofollow`, and none has a `loading.tsx` (links show `PendingLinkIndicator`). Admin paths are not in `NAV_ITEMS`; the account menu shows an "Admin panel" link to admins.
  - Access: every page calls `requireAdmin(locale, returnPath)` and every Server Action calls `authorizeAdminAction` first (the layout checks nothing). Logged-out visitors go to `/login?reason=admin` and customers go home (actions return `forbidden`). An admin whose login is older than 12 hours must log in again (`reason=adminReauth`); the login action then revokes the replaced session through Better Auth's adapter (not `auth.api.revokeSession`, which would delete the new cookie). The rules are pure in `access-rules.ts`.
  - The role is `users.isAdmin`, changed only by `npm run admin:grant -- <email>` / `npm run admin:revoke -- <email>` (`scripts/admin-role.ts`, verified accounts only). It takes effect on the next request.
  - Forms use `AdminActionState` (`withAdminNonce`) and remount with `key={state.nonce}` so typed values come back after an error. Deleting a product and changing an order status take two steps: `intent=review` returns `confirm`, then `intent=confirm` acts. Stale writes are refused: products carry a `version` (guarded `updateMany`), and status changes compare the expected status.
  - Main and hover photos (010 research R2/R3): each photo card has native `mainPhoto` and `hoverPhoto` radios (the submitted `photos[n]` index). The server applies `arrangePhotos` (`photo-roles.ts`): typed positions sort first, the main moves to the front, and the hover falls back to the photo after the main. With JavaScript, choosing a main moves its card to the front and the hover badge moves (announced); without it, no main radio starts checked, so typed positions alone decide the order. "Add photos" takes several files and adds only as many as fit (8 at most).
  - Photos: the browser crops to 4:5 and scales to at most 1600 x 2000 before uploading. The server checks and re-encodes every file with `sharp` (`photo-processing.ts`: size, format, pixel limit, minimum 800 x 1000, auto-orient, JPEG) and stores it in the `photo_files` table (bytea), served with immutable caching by `src/app/media/products/[file]/route.ts`. Unattached uploads are swept after 24 hours. Without JavaScript, the form uploads one photo at a time (`intent=upload`, at most 4 MB) and takes typed positions and remove boxes.
  - Stock (011 research R8): the add form takes a starting `stock`; the edit form shows "In stock: N" and takes a signed `stockChange`, applied at save time with a guarded `stock = stock + Δ` (never stale; refused outside 0–9999 with the current stock). The overview has a stock panel (`admin-stock-panel.tsx`, `countStockLevels`), and the product list a Stock column, level badges and a `?stock=low|out` filter.
  - Order statuses (013): the status form and the order list filter offer all five statuses, and the history labels customer cancellations "by the customer". A stale status change can now also come from the customer cancelling.
  - Delivery (012): `/admin/delivery` edits the three slots and the fee in one form (`delivery-settings-input.ts`, `delivery-settings-store.ts`), guarded by `delivery_settings.version` (a stale save is refused with the typed values kept), and shows the next 7 days' bookings. Restoring a cancelled order into a full slot is allowed, but the confirm step warns (`slotOverflowOnRestore`). The order list takes `date` and `slot` (`morning`…, `none` for older orders) filters.
  - Every catalog write calls `revalidateCatalog()` (`updateTag("catalog")` plus the locale layout path), so the shop shows changes on the next visit. Product, category and occasion text is checked by `content-rules.ts` (no religious occasions, constitution VII).
  - Logs (`src/lib/admin/log.ts`) carry ids only (admin, product, photo, order, category, occasion).
- **Account** (`src/lib/account/`, `src/components/account/`, contracts in `specs/009-user-profile/`):
  - Routes: `/account` (sections `#details`, `#addresses`, `#password`), `/account/addresses/new` and `/account/addresses/{id}`. All are dynamic and `noindex`, with no `loading.tsx` (links show `PendingLinkIndicator`). Guests go to `/login?reason=account`; another customer's or an unknown address id is a 404.
  - `users.phone` is a plain column outside Better Auth (no `additionalFields`), saved with the name in one Prisma update; the header picks up the new name through `useSession().refetch()`.
  - `saved_addresses`: at most 10 per customer, the first is the default, and a partial unique index (`saved_addresses_one_default`, added by hand to the migration) allows one default per user. Every write runs in a transaction that first locks the user row (`SELECT … FOR UPDATE`, `address-store.ts`); deleting the default makes the newest remaining address the default. A vanished address (another tab, or someone else's id) redirects to `/account?notice=missing#addresses`. Deleting takes two posts (`intent=review|confirm|keep`).
  - Checkout: `SavedAddressPicker` is its own GET form (`/checkout?address=<id>|new` with "Use this address" without JavaScript; with it, choosing a radio fills the details inputs). `chooseCheckoutAddress` (`src/lib/checkout/saved-address-choice.ts`) sets the precedence: explicit id, `new`, the draft, the default address. A hidden `addressSource` plus the unticked "Save to my addresses" box save a new address after the draft; the review page shows `?address=saved|notSaved|saveFailed`. Orders copy the address, so later edits never change them. "I'm the recipient" also fills the profile phone.
  - Password: `auth.api.changePassword` with `revokeOtherSessions: true` (Better Auth deletes every session and starts a new one here). Wrong current passwords are throttled per account (`PASSWORD_CHANGE_FAILURE`, 5 per 15 minutes, `decidePasswordChange`). The "password changed" email (with the time in `STORE_TIME_ZONE`) is sent in the page's language, passed directly rather than through `getEmailLocale`.
  - Logs (`src/lib/account/log.ts`) carry user and address ids only.
- **Emails** (`src/lib/email/`, contracts in `specs/014-order-emails/contracts/emails.md`, which replaces 002's "Common structure"):
  - `renderEmailLayout` (`render.ts`) is the one layout: table-based, inline styles, `lang`/`dir`, logical alignment only, a hidden preheader, blocks (`paragraph`, `details`, `items`, `totals`, `note`), a bulletproof button with the link written out, and a footer with store and contact links. The header rebuilds the stacked logo: the sprig image `public/email/logo-mark.png` (drawn by `npm run email:logo` from `SprigMark`; rerun only when the mark changes) over the wordmark as live text, so the name shows with images blocked. Colors come from `design-tokens.ts` by name (`email-theme.ts`); no hex in email code. `renderAccountEmail` puts the three account emails in it with their old wording.
  - Interpolated names and order numbers go through `isolate()` (Unicode isolates); Western values in details use `<bdi dir="ltr">`.
  - Order emails (`src/lib/checkout/order-email.ts`, server-only) are sent from `placeOrderAction`, `changeOrderStatusAction` and `cancelOrderAction` inside `after()`, once the change is committed: tried once, never awaited by the response, never thrown (failures are logged by `logOrderEmailEvent`, ids only). A repeated `checkoutKey` sends nothing.
  - Language: `orders.locale` (nullable, CHECK `orders_locale_valid`) is written by `placeOrder` and never changed; `orderEmailLocale` falls back to `users.locale`, then `en`. `buildOrderEmailView` (pure) reads only the order's copied names and amounts.
  - `statusEmailKind` (`order-status.ts`) picks the wording: cancelled by the customer or the store, `reopened` (out of Cancelled), `backToPending` (to Pending otherwise), or the new status. Status emails show the change time from the `order_status_changes` row, which `applyStatusChange` now returns.
  - The admin status confirmation has a native `notifyCustomer` checkbox (ticked by default; a justified deviation from shadcn, see the 014 plan); customer cancellations always email.
  - The `file` transport also writes `meta` (`orderNumber`, `status`). E2E tests wait for order emails with `waitForEmail(to, type, { orderNumber, status })` and count them with `countEmails`.
- **Layouts.** `src/app/layout.tsx` only passes its children through. `src/app/[locale]/layout.tsx` renders `<html lang dir>` (the direction comes from `getDirection` in `src/i18n/locale-config.ts`), the fonts, the header and footer, and `NextIntlClientProvider`.
  - `src/app/not-found.tsx` renders its own full document, for requests that never reach a valid locale.
  - Unknown paths under a locale go to `[locale]/[...rest]/page.tsx`, which shows the translated 404 page.
- **Page pattern** (see any page in `src/app/[locale]/*/page.tsx`):
  1. Call `resolveLocale(params)` from `src/i18n/resolve-locale.ts`. It checks the locale segment (404 if it's invalid) and calls `setRequestLocale` so the page can be rendered statically.
  2. Read text with `getTranslations({ locale, namespace })`.
  3. Export `generateMetadata` built with `buildPageMetadata` from `src/lib/page-metadata.ts`. It adds hreflang links for each page; the layout deliberately adds none.
  4. If the page belongs in the navigation, add it to `NAV_ITEMS` in `src/lib/nav-items.ts`.
- **Folders:**
  - `messages/`: `en.json` and `ar.json`
  - `src/i18n/`: routing, navigation helpers, request config, direction helpers
  - `src/components/layout/`: header, footer, navigation, mobile menu, language switch, account menu
  - `src/components/auth/`: auth forms and their building blocks
  - `src/components/ui/`: shadcn/ui components (`components.json`: RTL mode, lucide icons; `badge.tsx` has `muted`, `warning` and `destructive-outline`). They are edited copies, so change them in place; labels come in as props because literal text is a lint error.
  - `src/components/catalog/`: product card and grid, category links, gallery, price, flower info, shop filters (desktop form, phone sheet, chips, color swatch, results shell), and the listing pieces (results bar, summary, sort, pagination)
  - `src/components/occasions/`: occasion tile, grid and photo banner; `src/components/layout/` also has the search box and phone search toggle
  - `src/components/home/` (hero slider, featured products, shop by occasion), `src/components/decor/` (SVG illustrations), `src/components/style-guide/`, `src/components/page-section.tsx` (the heading block used by placeholder, 404 and error pages)
  - `src/components/icons/`
  - `src/assets/images/`: photos imported statically by `next/image`. Every photo is listed with its source and license in `src/assets/images/CREDITS.md`, and must follow constitution Principle VII (people may appear, from hands to full bodies, but never facial details).
  - `src/lib/`: shared constants and helpers; `db.ts` (Prisma client), `env.ts` (validated env vars)
  - `src/lib/auth/`: Better Auth config, schemas, throttling, token checks, logging
  - `src/lib/cart/`: cart rules, store (server-only), guest token, localizing, action state; `src/components/cart/`: provider, add-to-cart form, quantity stepper, cart line, summary, empty state, notices, header cart link
  - `src/lib/checkout/`: delivery dates, slots and their store, order pricing, the details schema, order rules (numbers, limits, cart comparison), order statuses (`order-status.ts`) and their writes (`order-status-store.ts`, server-only), the store (server-only), localizing, access, formatting, logging, action state; `src/components/checkout/`: steps, details form, date, slot and gift fields, delivery charges, cart list, summary, place-order form, empty state, limit notice; `src/components/orders/`: order page, list, empty state, status badge, status timeline, cancel form, slot text, cart count reset
  - `src/lib/account/`: profile, address and password schemas, address rules (limit, default, order, checkout matching), the profile and address stores (server-only), notices, logging, action state; `src/components/account/`: account sections, profile form, saved address list, card and form, set-default and two-step delete forms, notices, change-password form
  - `src/lib/admin/`: access checks, action state, order and product stores (server-only), product, catalog-text and delivery settings input schemas, the delivery settings store, photo rules, roles (main and hover), processing and storage, slugs, logging; `src/components/admin/`: admin nav, notices, stock panel, delivery settings form and bookings table, order list, filters and status form, product table, product form (slug, care tips, photo manager), delete form, category and occasion lists and form
  - `src/lib/catalog/`: catalog queries, localizing, slug and seed schemas, lifespan wording, occasions, colors, shop query parsing and matching, sorting, pagination, the listing loader, search normalization, price input, stock rules and the stock store; `src/lib/money.ts` (minor-unit helpers)
  - `src/lib/email/`: the branded layout (`render.ts`), theme (`email-theme.ts`), templates (account and order emails) and transports
  - `public/images/products/`: sample product photos, also listed in `src/assets/images/CREDITS.md`
  - `prisma/`: schema and migrations (the client is generated into `generated/`, git-ignored)
  - `tests/unit/` and `tests/e2e/` (`tests/e2e/helpers/` has the outbox reader and user/database helpers)
- Code comments cite spec IDs such as `FR-012`, `research R3` or `contracts/routes.md`. Look them up in the matching `specs/NNN-*/` folder.

## Tech Stack

- **Core:** Next.js 16.4.6 (App Router, Turbopack), React 19.3.0, TypeScript 5 (strict), Node >= 24
- **Text and styling:** next-intl ^4.15.1 and Tailwind CSS 4.3.3
  - Tailwind is set up through `@tailwindcss/turbopack` in `next.config.ts`.
  - Theme colors are hex variables in `:root` of `src/app/globals.css`, mapped to Tailwind by `@theme inline`: `background`, `foreground`, `card`, `primary`, `secondary`, `accent`, `leaf`, `muted`, `muted-foreground`, `border`, `input`, `ring`, `destructive`, `success`, `warning` (plus `*-foreground` pairs). There is no `tailwind.config`. When you change a color, also update `src/lib/design-tokens.ts`; `theme-contrast.test.ts` checks that they match and that each pair meets WCAG AA.
  - Fonts: Cormorant Garamond (Latin headings, `font-display`), Cinzel (engraved capitals for the logo and hero titles, `font-caps`) and Mulish (Latin body); Amiri (Arabic headings, regular weight) and Tajawal (Arabic body). They switch through `:lang(ar)` in `globals.css`. Arabic text never gets letter-spacing, because it would break letter joining.
  - `label-caps` (a custom utility in `globals.css`) is the small tracked-capitals style for navigation, buttons and labels; in Arabic it becomes plain text one step larger. Buttons are rectangular (`rounded-sm`) and already use it.
  - Icons are Lucide line icons at `strokeWidth={1.25}`. Keep motion brisk: 150–200 ms transitions. The one exception is the product card's slow "bloom" hover (the view from above opens from the centre), defined in `globals.css`.
  - UI: shadcn/ui on `radix-ui`, `class-variance-authority`, `tailwind-merge` (`cn` in `src/lib/utils.ts`), `lucide-react`; the hero slider uses Embla (`embla-carousel-react`, `embla-carousel-autoplay`); the delivery date `Calendar` uses react-day-picker 10.0.2 (pinned exactly; its v10 API differs from the v9 one the shadcn template targets, see 007 research R3).
- **Data and auth:** PostgreSQL 17 (Docker locally), Prisma 7.10 with `@prisma/adapter-pg`, Better Auth 1.7.23 (pinned exactly; several behaviours were checked against this version), Zod 4
- **Images:** `sharp` 0.35.5 (pinned exactly) checks and re-encodes admin photo uploads on the server
- **Testing and linting:** Vitest ^5.1.0 (unit), Playwright ^1.65.0 with Chromium only (e2e) plus `@axe-core/playwright` for accessibility checks (`tests/e2e/helpers/axe.ts`), ESLint 9 with `eslint-config-next`

## Environment

Copy `.env.example` to `.env.local` (git-ignored). `src/lib/env.ts` validates every variable at server start: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `EMAIL_TRANSPORT` (`resend` | `log` | `file`), `EMAIL_FROM`, `RESEND_API_KEY` when the transport is `resend`, `STORE_CURRENCY` (a three-letter ISO code, default `USD`), and `STORE_TIME_ZONE` (required, an IANA zone such as `Asia/Riyadh`: the store's clock for delivery dates and the same-day cut-off; the build fails without it). Production must use `resend`. `BETTER_AUTH_URL` is also the site origin used for link preview image URLs.

- `log` prints emails (with their links) to the server console, for local development.
- `file` writes each email as JSON to `.outbox/`; the e2e tests read it.
- With `log` or `file`, any address at the domain `send-fail.test` fails to send on purpose, to test send errors.

## Commands

```bash
docker compose up -d db   # start PostgreSQL (needed by the app and the e2e tests)
npm run db:migrate        # apply Prisma migrations and regenerate the client
npm run db:seed           # add missing categories/occasions, and sample products if there are none (never overwrites)
npm run admin:grant -- you@example.com   # make a verified account an admin (admin:revoke undoes it)
npm run email:logo        # redraw public/email/logo-mark.png from SprigMark (only when the mark changes)

npm run dev          # dev server at http://localhost:3000
npm run build        # production build (npm run start serves it)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint, including the no-hardcoded-text rules
npm run test         # Vitest: tests/unit/**/*.test.ts
npm run test:e2e     # Playwright: builds and starts a production server first

npx vitest run tests/unit/messages-parity.test.ts   # one unit test file
npx vitest run -t "<test name>"                     # tests matching a name
npx playwright test tests/e2e/routing.spec.ts       # one e2e file
npx playwright install chromium                     # one-time e2e setup
```

Locally, Playwright reuses whatever server is already running on port 3000. If a dev server is running, the e2e tests run against it, not against a production build. A reused server must have been started with `EMAIL_TRANSPORT=file`, or the email tests can't read the outbox. The e2e run migrates and seeds the database before the build, and its global setup does the same again, clears `.outbox/` and resets the delivery settings (every slot at capacity 999, no fee; specs that change them run in the serial `catalog-mutating` project); each test uses fresh accounts and its own `X-Forwarded-For` IP, so tests never throttle each other.

## Conventions

The full rules are in `.specify/memory/constitution.md`, which overrides conflicting habits. In short:

- **Naming:**
  - Files and folders: kebab-case (`site-header.tsx`)
  - Components and types: PascalCase
  - Variables and functions: camelCase
  - Constants: UPPER_SNAKE_CASE (`NAV_ITEMS`, `LOCALE_COOKIE_NAME`)
  - Translation keys: camelCase, grouped by feature (`cart.emptyMessage`)
- **Text:** every user-facing string goes in **both** `messages/en.json` and `messages/ar.json`. `src/types/next-intl.d.ts` types the keys from `en.json`.
- **Navigation:** use `Link`, `useRouter`, `usePathname` and `redirect` from `@/i18n/navigation`, not from `next/link` or `next/navigation`.
- **Components:** write Server Components by default. Mark a component `"use client"` only when it needs interactivity (the language switch, mobile menu, account menu and auth forms do).
- **Forms:** pass the Server Action straight to `useActionState` so forms work before hydration, and send the locale as a hidden field (see `add-to-cart-form.tsx`). The auth forms still bind it with `.bind()` in `use-auth-action.ts`, which hangs the server on a no-JavaScript post (see **Cart** above). Validate every input on the server with Zod, and never send passwords back to the form.
- **Database:** go through Prisma only. Raw SQL is allowed only with parameters.
- **Money** (constitution Principle VIII): the store has one currency, `STORE_CURRENCY`. Store prices as whole numbers in the smallest unit (`priceMinor`, cents for USD), never as decimals, and show them only through the `Price` component, which formats for the page's language.
- **Next 16 params:** `params` is a Promise and has to be awaited.
- **Commits:** use Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`).
- **Feature workflow:** each feature follows the Spec Kit steps `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. The artifacts go in `specs/NNN-name/`, and `.specify/feature.json` points to the active feature.

## Do

- Use logical Tailwind utilities that work in both directions: `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`, `border-s`, `rounded-e`. Flip directional icons with `rtl:-scale-x-100`.
- Build UI from `src/components/ui/` (`Button`, `Input`, `Card`, `Alert`, …) and the theme tokens; don't hard-code hex colors in components. Check new pieces on `/en/style-guide` and `/ar/style-guide`.
- Format numbers, dates and currency with next-intl's `getFormatter` or `useFormatter`.
- Give every async action or view a loading state, and make every error the user can see translated and actionable. Make interactive elements keyboard-accessible, with translated labels.
- Design for small screens first.
- Run typecheck, lint, unit tests and e2e tests before merging. All of them must pass.
- Add a Constitution Check to every plan.

## Don't

- Don't put literal text in JSX, or literal `aria-label`/`alt`/`title`/`placeholder` values, in `src/**/*.tsx`. ESLint rejects them.
- Don't add a translation key to only one message file. `messages-parity.test.ts` fails.
- Don't use left/right classes such as `ml-`, `pr-`, `left-` or `text-right`. `no-physical-direction-classes.test.ts` fails.
- Don't use `any`. It's a lint error; use `unknown` and narrow it.
- Don't let the browser language choose the locale, and don't write the locale cookie anywhere except the language switch.
- Don't build future-phase features (payments, delivery time slots, reviews, coupons, bouquet builder) or placeholder UI for them until they have their own spec.
- Don't let the seed overwrite existing rows; admins edit the catalog in the panel.
- Don't add a runtime dependency unless a plan justifies it.
- Don't create backup copies of files or folders (such as `.next-old` or `*.bak`). Git is the
  backup. If something needs a reset, delete it, or ask first.
- Don't rename framework or tool files. Use their standard names, for example `.env.local` (not
  `.env_local`), `.next/`, `next.config.ts`, `prisma/schema.prisma`.
