# Contract: Routes, Actions and Access

**Feature**: `008-admin-panel` | **Data model**: [../data-model.md](../data-model.md)

Every path below is under `/{locale}` (`/en` or `/ar`), except `/media/…`. All admin pages are
dynamic and carry `robots: noindex, nofollow`. None of them has a `loading.tsx`.

## Access matrix (FR-002, FR-003, FR-003a, R2)

| Visitor | Admin page | Admin Server Action |
|---------|-----------|---------------------|
| Logged out | 307 → `/{locale}/login?next=/{locale}/admin/…&reason=admin` | Redirect to the same login URL (with and without JS), nothing written |
| Logged-in customer (not admin) | 307 → `/{locale}` | `{ status: "forbidden" }`, nothing written |
| Admin, login older than 12 h | 307 → `/{locale}/login?next=…&reason=adminReauth` | Redirect to the same login URL (with and without JS), nothing written |
| Admin, login within 12 h | 200 | Runs |

Rules:
- The check runs in every page and every action (`requireAdmin(locale, returnPath)`,
  `authorizeAdminAction(locale, returnPath)`), never only in `admin/layout.tsx`. A redirect from
  a Server Action works the same with and without JavaScript, as in 007's checkout actions.
- `returnPath` is the page's own path plus its validated query string (for example
  `/admin/orders?status=PENDING`), never a value taken unchecked from the form.
- The role is read from the database on every request, so removing it takes effect at once
  (US1-8).
- `next` is checked by the existing `returnPathSchema`, so only same-site `/{locale}/…` paths are
  accepted.

## Pages

| Path | Purpose | Spec |
|------|---------|------|
| `/admin` | Panel home: links to Orders, Products, Categories and Occasions. No statistics (out of scope). | US1-4 |
| `/admin/orders` | Order list. Query: `status`, `q`, `page` (R12) | US2-1..3, FR-018 |
| `/admin/orders/[orderNumber]` | Order detail, status change form and history. An unknown or invalid number → the translated 404 page. | US2-4..7, FR-019..022 |
| `/admin/products` | Product list. Query: `q`, `category` (a category slug) | US3-1, FR-007 |
| `/admin/products/new` | Add-product form | US4 |
| `/admin/products/[productId]` | Edit-product form plus the delete section. Unknown id → 404. | US3, US5 |
| `/admin/categories` | The 4 categories: names in both languages, product counts, an Edit link each | US6-1, FR-016 |
| `/admin/categories/[categoryId]` | Category name form | US6-2, US6-5 |
| `/admin/occasions` | The 8 occasions: illustration, names, product counts, an Edit link each | US6-3 |
| `/admin/occasions/[occasionId]` | Occasion names and description form | US6-4, US6-5 |

Changed pages:
- `/login`: accepts `reason=admin` and `reason=adminReauth`. With `adminReauth`, a logged-in
  visitor sees the form instead of being sent home (R2).
- The account menu (desktop and phone): shows an "Admin panel" link to `/admin` when
  `session.user.isAdmin`, with a `PendingLinkIndicator`.

There is no add, delete, reorder or slug control for categories or occasions (FR-017).

## Server Actions (`src/app/[locale]/admin/**/actions.ts`)

Every action follows the same steps:
1. Calls `authorizeAdminAction(locale, returnPath)` first.
2. Validates every field with Zod.
3. Receives a hidden `locale` field and is passed straight to `useActionState` (never
   `.bind()`, see CLAUDE.md "Cart").
4. Returns an `AdminActionState` stamped with a nonce (`withNonce`), with
   `status: "idle" | "success" | "invalid" | "confirm" | "stale" | "deleted" | "unchanged" | "forbidden" | "error"`.
5. Returns `fieldErrors` as translation keys and `values` echoing everything typed (FR-009).

| Action | Input | Effects | Results |
|--------|-------|---------|---------|
| `saveProductAction` | The product form (see data-model `productInputSchema`), plus `productId?`, `version?`, `intent: "save" \| "upload"`, and `photoFile?` (a no-JS upload) | `intent=upload`: processes one photo (R5) and returns the state with it appended; the product isn't saved. `intent=save`: creates the product (position = last) or runs the guarded update (R9), replaces photos and occasions, then `updateTag("catalog")` and `revalidatePath("/[locale]", "layout")` (R14). Both a new and an edited product then redirect to the edit page with `?saved=1` (`&created=1` for a new one), so the form reloads with the new image ids and version. | Redirect on success; `invalid`, `stale`, `deleted`, plus field errors such as `slugTaken`, `photoCount`, `careTipsCount`, `religiousOccasion` |
| `uploadProductPhotoAction` | `photo` (File), `locale` | Sweeps (R7), checks the pending-upload limit, processes, inserts `photo_files` | `{ status: "success", fileId, previewUrl }`, or `invalid` with `photoType`, `photoTooLarge`, `photoTooSmall`, `photoUnreadable` or `tooManyPending` |
| `deleteProductAction` | `productId`, `intent: "review" \| "confirm"` | `review` returns `confirm` with the product name. `confirm` deletes (R10), sweeps, revalidates (R14), and redirects to `/admin/products?deleted=1`. | `confirm`, `deleted` (already gone) |
| `saveCategoryAction` | `categoryId`, `nameEn`, `nameAr` | Updates names, revalidates (R14) | `success`, `invalid` |
| `saveOccasionAction` | `occasionId`, names, descriptions | Updates text, revalidates (R14) | `success`, `invalid` (including `religiousOccasion`) |
| `changeOrderStatusAction` | `orderId`, `expectedStatus`, `newStatus`, `intent` | `review` returns `confirm`. `confirm` runs the guarded update and inserts the history row (R13). Customer pages are dynamic, so there's no revalidation. | `success`, `confirm`, `stale` (with `currentStatus`), `unchanged` |

`next.config.ts`: `experimental.serverActions.bodySizeLimit = "11mb"` (R6).

## Media route (R8)

`GET /media/products/{id}.jpg` (route handler `src/app/media/products/[file]/route.ts`, outside the
locale tree, skipped by the proxy matcher because it has a file extension):

| Case | Response |
|------|----------|
| `{id}` matches a `photo_files` row | 200, `Content-Type: image/jpeg`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, the bytes |
| Bad shape, unknown id, or any method other than GET/HEAD | 404 (405 for other methods) |

## Session API change

`GET /api/auth/get-session` (allowlisted) now returns `user.isAdmin: boolean` in its trimmed body
(`PublicSession`). Nothing else is added to the allowlist.

## Operator script (R3)

```text
npm run admin:grant  -- <email>
npm run admin:revoke -- <email>
```

| Case | Output | Exit code |
|------|--------|-----------|
| Granted / revoked | `Admin role granted to user <id>.` / `… removed from user <id>.` | 0 |
| Already in that state | `User <id> is already an admin.` / `… is not an admin.` | 0 |
| No account | `No account with that email.` | 1 |
| Email not verified | `That account's email is not verified; nothing changed.` | 1 |
| Missing or invalid argument | Usage text | 2 |

## Seed (FR-029, R15)

`npm run db:seed`:
- Creates any missing category or occasion, and never updates existing ones.
- Loads sample products only when the products table is empty. Otherwise it prints
  `Store already has products; sample products skipped.`
- Never touches orders, users or photo files.

## Logging (FR-027, R17)

One JSON line per event, with ids and order numbers only, for example:

```json
{"scope":"admin","event":"order status changed","outcome":"success","adminId":"…","orderId":"…","orderNumber":"K7MQ4T9D","from":"PENDING","to":"DELIVERED"}
```

Logs never carry names, emails, phones, addresses, gift messages or product text.
