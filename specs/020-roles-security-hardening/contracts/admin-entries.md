# Contract: Admin entry list (FR-005–FR-008, SC-001)

The test `tests/unit/admin-entries.test.ts` keeps this list as `ADMIN_PAGES` and `ADMIN_ACTIONS` and fails when the
files under `src/app/[locale]/admin/` don't match it, or when an entry lacks its check (research R1).

## Rules

- **Page**: the default export calls `requireAdmin(locale, returnPath)` before any `await` other than
  reading the URL (`resolveLocale(params)`, `params`, `searchParams`).
  Guest → `/login?next=…&reason=admin`; customer → home; login older than 12 h →
  `/login?next=…&reason=adminReauth`.
- **Action**: each exported function's first `await` is `authorizeAdminAction(…)`: before it, the
  action may only read the locale and the record id it needs for the return path, never the database. Guest or old login → redirect to login; customer →
  `forbidden`. Nothing is written when refused.
- **Admin-only data outside the panel**: `/media/reviews/[file]` serves a hidden photo to an admin
  only when `adminAccess(...) === "ok"` (research R2).

## Pages (18)

| Path (`/{locale}/admin…`) | File |
|---------------------------|------|
| `` (dashboard) | `admin/page.tsx` |
| `/orders` | `admin/orders/page.tsx` |
| `/orders/{orderNumber}` | `admin/orders/[orderNumber]/page.tsx` |
| `/products` | `admin/products/page.tsx` |
| `/products/new` | `admin/products/new/page.tsx` |
| `/products/{productId}` | `admin/products/[productId]/page.tsx` |
| `/categories` | `admin/categories/page.tsx` |
| `/categories/{categoryId}` | `admin/categories/[categoryId]/page.tsx` |
| `/occasions` | `admin/occasions/page.tsx` |
| `/occasions/{occasionId}` | `admin/occasions/[occasionId]/page.tsx` |
| `/delivery` | `admin/delivery/page.tsx` |
| `/reviews` | `admin/reviews/page.tsx` |
| `/reviews/{id}` | `admin/reviews/[id]/page.tsx` |
| `/coupons` | `admin/coupons/page.tsx` |
| `/coupons/new` | `admin/coupons/new/page.tsx` |
| `/coupons/{couponId}` | `admin/coupons/[couponId]/page.tsx` |
| `/customers` | `admin/customers/page.tsx` |
| `/customers/{userId}` | `admin/customers/[userId]/page.tsx` |

## Actions (11)

| File | Exports |
|------|---------|
| `admin/orders/actions.ts` | `changeOrderStatusAction`, `markRefundedAction` |
| `admin/products/actions.ts` | `uploadProductPhotoAction`, `saveProductAction`, `deleteProductAction` |
| `admin/categories/actions.ts` | `saveCategoryAction` |
| `admin/occasions/actions.ts` | `saveOccasionAction` |
| `admin/delivery/actions.ts` | `saveDeliverySettingsAction` |
| `admin/reviews/actions.ts` | `moderateReviewAction` |
| `admin/coupons/actions.ts` | `saveCouponAction`, `setCouponEnabledAction` |

## Replay test (`tests/e2e/admin-actions-replay.spec.ts`)

For each action above: as an admin with JavaScript off, open the page holding its form, read the
form's fields (Next's hidden `$ACTION_ID_…` field included), then POST the same multipart body to
the same URL with (a) no session and (b) a customer session. Expect a redirect to login or the
forbidden page, and the relevant row(s) unchanged (compared through the database helper).
