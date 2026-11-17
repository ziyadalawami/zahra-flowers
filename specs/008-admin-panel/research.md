# Research: Basic Admin Panel

**Feature**: `008-admin-panel` | **Date**: 2026-11-17 | **Spec**: [spec.md](./spec.md)

Each decision lists what was chosen, why, and what was rejected. Spec references are to
`specs/008-admin-panel/spec.md` unless another feature is named.

---

## R1. The admin role

**Decision**: A boolean column `users.is_admin` (default `false`), declared to Better Auth as an
additional user field with `input: false`, so no sign-up or update request can set it. The
session's user object then carries `isAdmin`, read fresh from the database on every
`auth.api.getSession` call (the project has no session cookie cache). `PublicSession` (the trimmed
`GET /api/auth/get-session` body) gains `user.isAdmin`, which the account menu uses to show the
"Admin panel" link (FR-004).

**Rationale**:
- FR-001 asks for one admin level. A boolean is the smallest model that says that.
- Because `getSession` reads the user row each time, removing the role takes effect on the next
  request (US1-8) with no session revocation.
- Better Auth's HTTP surface is already an allowlist (`get-session`, `sign-out`), so its
  update-user endpoint is unreachable. `input: false` is a second guard.

**Alternatives considered**:
- *Better Auth `admin` plugin*: brings roles, bans, impersonation and user-management endpoints
  that this feature excludes (customer management, role management). It would also need its
  endpoints allowlisted or blocked. Rejected as far more surface than needed.
- *A `role` enum (`CUSTOMER`, `ADMIN`)*: no second role is planned (spec Assumptions). It's easy to
  migrate to later, so YAGNI (constitution V).
- *A separate `admins` table*: an extra join on every check for no gain.

---

## R2. Access checks on every request

**Decision**: One pure function decides access, and two server-only wrappers use it.

- `adminAccess({ session, now })` in `src/lib/admin/access-rules.ts` returns one of four answers,
  checked in this order:
  - `login`: no session.
  - `home`: logged in, not an admin.
  - `reauth`: an admin whose `session.createdAt` is more than 12 hours before `now` (FR-003a).
  - `ok`: anything else.
- `requireAdmin(locale, returnPath)` in `src/lib/admin/access.ts` is called at the top of
  **every** admin page, with the page's path plus its validated query string. It redirects as
  follows:
  - `login` → `/login?next=…&reason=admin`
  - `reauth` → `/login?next=…&reason=adminReauth`
  - `home` → `/` in the current locale
- `authorizeAdminAction(locale, returnPath)` is called first in **every** admin Server Action,
  before anything touches the database. `login` and `reauth` redirect to the same login URLs as a
  page (a redirect from a Server Action works with and without JavaScript, as in 007's checkout
  actions); `home` returns `{ status: "forbidden" }`.
- The admin `layout.tsx` only draws the panel's navigation and performs **no** check. Next keeps
  layouts across client navigations, so a layout check would not run on every request (Next 16
  authentication guide). The pages and actions are the boundary (constitution VI, FR-002).

The 12-hour rule uses `session.createdAt`. Sessions are never extended
(`disableSessionRefresh: true`), so that value is the login time.

**Logging in again**: the login page normally sends logged-in visitors home
(`redirectIfLoggedIn`). With `reason=adminReauth` it shows the form plus a translated note instead.
After a successful login, the login action revokes the session it replaced (its token is read
before signing in) through Better Auth's adapter (`(await auth.$context).internalAdapter.deleteSession(token)`),
so stale admin sessions don't pile up. Only a session of the same user is revoked, and no session
row is touched outside the auth library (constitution VI). `auth.api.revokeSession` was tried
first and dropped: when the revoked token is the request cookie's own session, Better Auth 1.7.23
deletes the session cookie, and `nextCookies` writes that over the cookie the new login just set. A revoke failure is logged
and doesn't fail the login. The storefront keeps working with the old session
until the admin logs in again (FR-003a).

**Rationale**: a pure function can be unit-tested for every combination (FR-028), and putting the
check in pages and actions follows the framework's guidance.

**Alternatives considered**:
- *A check in `src/proxy.ts`*: the proxy can't reach the database cheaply on every request, and
  hiding routes there is not authorization by itself.
- *Better Auth `freshAge`*: it only guards Better Auth's own sensitive endpoints, which we don't
  expose.

---

## R3. Creating the first admin

**Decision**: A script `scripts/admin-role.ts` run with `tsx`:

```text
npm run admin:grant -- owner@example.com
npm run admin:revoke -- owner@example.com
```

What it does:
- Trims and lowercases the email, as sign-up does, then looks the user up by email.
- An unknown email, or an account whose email isn't verified, changes nothing, prints why and
  exits with code 1 (US1-2).
- Granting to an admin, or revoking from a non-admin, succeeds without changing anything.
- It prints only the outcome and the user id. It never reads, creates or prints a password
  (FR-005).
- Like `prisma/seed.ts`, it loads `.env.local`/`.env` and builds its own Prisma client, because
  `src/lib/db.ts` is `server-only`.
- It is not run by deployments. The operator runs it against production with `DATABASE_URL` set,
  the same way as the seed.

**Rationale**: there is no admin who could grant the role, and putting credentials in sample data
is forbidden by FR-005 and constitution VI.

**Alternatives considered**:
- *An `ADMIN_EMAILS` env var checked at login*: it puts the role in configuration, makes removing
  the role need a redeploy, and couples auth to env parsing.
- *A seed-created admin with a password*: forbidden by FR-005.

---

## R4. Where uploaded photos are stored

**Decision**: In PostgreSQL. A `photo_files` table holds the processed JPEG bytes (`bytea`, about
150–500 KB each), with the width, height, size and the uploading admin.
- An uploaded photo's `product_images.path` is `/media/products/{fileId}.jpg`, served by a route
  handler (R8).
- Existing sample photos keep their `/images/products/…` paths in `public/` (spec Assumptions).
- The storefront keeps reading `path` and needs no change.

**Rationale**:
- Vercel functions can't keep files written at run time (spec Assumptions), so files must go
  somewhere else. The database already survives deployments, needs no new service, account, SDK
  or secret, and works offline for development and e2e tests.
- A product's photos and its row change in one transaction, so a save never points at a photo
  that isn't stored.
- Sizes are small: a catalog of 100 products with 4 photos each is about 120–200 MB.
- `next/image` resizes and caches the photos, so the route is hit roughly once per photo per
  deployment region.

**Alternatives considered**:
- *Vercel Blob*: the usual choice on Vercel. It needs a new runtime dependency (`@vercel/blob`),
  a store token, a second driver for local and e2e runs (or a network dependency in tests), remote
  image patterns, and cleanup across two systems. Rejected for now. `path` is the only thing
  readers use, so moving to object storage later is a data migration, not a code rewrite.
- *Writing into `public/`*: lost on every deployment.
- *S3 or R2*: the same objections as Blob, plus another vendor.

**Revisit when**: the catalog passes about 300 products, or the database plan's storage becomes a
cost concern.

---

## R5. Checking and processing photos

**Decision**: Use `sharp` 0.35.5 on the server, pinned exactly and added to `dependencies`. It is
already installed as Next.js's optional dependency for image optimization, so this adds no new
code to the install. Every uploaded file goes through `processProductPhoto(buffer)` in
`src/lib/admin/photo-processing.ts` (server-only):

1. Read the metadata with `sharp(buffer, { limitInputPixels: 50_000_000, animated: false })`.
   - The format must be `jpeg`, `png` or `webp`. The browser's declared type and the file
     extension are ignored.
   - Multi-frame images are refused.
   - Anything sharp can't decode is refused as "not an image".
2. Apply the EXIF orientation (`rotate()`), then check the oriented width ≥ 800 and height ≥ 1000.
   For any shape, this is the same as the centred 4:5 crop being at least 800 × 1000.
3. Centre-crop to 4:5 and fit within 1600 × 2000:
   `resize({ width, height, fit: "cover", position: "centre", withoutEnlargement: true })`. The
   target is the largest 4:5 box within both the image and 1600 × 2000.
4. Encode as JPEG (quality 82, mozjpeg). Sharp drops EXIF and GPS data by default, which protects
   the location where a photo was taken.

The size limit (10 MB) is checked on the uploaded file's byte length before decoding.

The pure rules (accepted formats, minimum size, crop box arithmetic) live in
`src/lib/admin/photo-rules.ts` so they can be unit-tested without sharp. Sharp itself is exercised
by a unit test that generates images in memory.

**Rationale**:
- Re-encoding is what makes "the preview shows exactly the trimmed view" (Clarification Q3) true:
  the stored file *is* the 4:5 view.
- Re-encoding also removes metadata and neutralizes malformed files.
- The pixel limit guards against decompression bombs.

**Alternatives considered**:
- *Store the original and crop with CSS `object-cover`*: the preview would match, but originals
  keep location data and use more storage.
- *Client-side processing only*: an admin request without JavaScript (or a forged one) would skip
  it. The server must check everything (constitution II).

---

## R6. Upload transport and the 10 MB limit

**Decision**: Photos are posted to a Server Action as `multipart/form-data`, and
`experimental.serverActions.bodySizeLimit` is set to `"11mb"`. The extra 1 MB covers the other form
fields and the multipart overhead (Next 16 `serverActions` docs).

- **With JavaScript** (the photo manager): when a file is chosen, the browser first checks the
  type, the 10 MB limit and the minimum size, and shows translated errors at once. Then it shrinks
  the photo on a canvas (centred 4:5 crop, at most 1600 × 2000, JPEG 0.92) and uploads the result,
  usually under 1.5 MB. The server still runs R5 on what it receives. Several photos upload one
  after another, each with its own progress and error.
- **Without JavaScript**: the original file is posted with the whole form (R7), so all 10 MB is
  accepted wherever the host allows it.

**Hosting limit (a deviation, recorded in plan.md)**: Vercel refuses function request bodies over
4.5 MB before the app sees them. So **without JavaScript, on Vercel**, photos over about 4 MB get
the platform's error page instead of a translated message. With JavaScript (the normal case), all
photos up to 10 MB work, because the browser shrinks them first. Two things handle this:
- The no-JavaScript hint shown in the form (`admin.photos.noScriptSizeHint`) states the 4 MB
  limit.
- `quickstart.md` notes it.

**Rationale**: one server path for both modes, with no direct-to-storage upload service (R4).
Shrinking in the browser also makes uploads fast on phone connections.

**Alternatives considered**:
- *Direct browser-to-storage uploads (Vercel Blob client uploads)*: these avoid the 4.5 MB cap but
  need R4's rejected service, and still don't work without JavaScript.
- *Lowering the store's limit to 4 MB everywhere*: this conflicts with FR-010, and phone photos are
  often 4–8 MB.

---

## R7. Upload lifecycle and cleanup

**Decision**:
- `uploadProductPhotoAction` processes one file (R5) and inserts a `photo_files` row with no
  product yet. It returns `{ fileId, previewUrl }`.
- The product form keeps an ordered list of photos as hidden fields: `photos[i].fileId` for a new
  upload, or `photos[i].imageId` for a photo the product already has, plus `altEn`/`altAr`.
- On save, the transaction replaces the product's `product_images` rows to match the list
  (delete, then create in order; positions start at 1).
- **Without JavaScript**: the product form has a file input and an "Upload photo" submit button
  (`name="intent" value="upload"`). The same save action receives the whole form, stores the photo,
  and returns the state with every typed value and the extended photo list, without saving the
  product.
- Photo order without JavaScript is set with number fields. A "Remove" checkbox removes a photo on
  the next submit (spec Edge Cases).
- **Cleanup**: a `photo_files` row not referenced by any `product_images.file_id` and older than
  24 hours is deleted. The sweep runs opportunistically at the start of each upload, product save
  and product delete (the same pattern as 007's checkout drafts), so no scheduler is needed.
  Abandoned uploads, photos removed from products and photos of deleted products all go this way.
- **Limit**: an admin can hold at most 40 unattached uploads at a time. Uploads past that are
  refused with `admin.photos.errors.tooManyPending`, so a stuck script or loop can't fill the
  database.
- `product_images.file_id` references `photo_files` with `ON DELETE RESTRICT`, so a photo in use
  can never be swept.

**Rationale**: the 24-hour grace period covers any open edit form. Opportunistic sweeping fits the
project's existing pattern.

**Alternatives considered**:
- *Uploading only on save*: 8 photos of up to 10 MB in one request would break every body limit.
  It would also give no preview before save, which US4-3 requires.
- *A cron job*: a new piece of infrastructure for a few rows a day.

---

## R8. Serving uploaded photos

**Decision**: a route handler at `src/app/media/products/[file]/route.ts` (outside `[locale]`):
- `GET /media/products/{cuid}.jpg` returns the bytes with:
  - `Content-Type: image/jpeg`
  - `Cache-Control: public, max-age=31536000, immutable` (ids are never reused, and files never
    change)
  - `X-Content-Type-Options: nosniff`
- Anything else is a 404.
- The proxy matcher already skips paths with a file extension, so the locale proxy never touches
  it.
- `next/image` treats it like the existing `/images/products/…` paths (a local `src`), so product
  cards, galleries and `sizes` keep working (FR-010 "serve them … like the existing product
  photos").

Unattached uploads are readable by anyone who knows their random id. That's acceptable: they're
admin-uploaded flower photos with no personal data, and they expire within 24 hours.

**Alternatives considered**:
- *Base64 data URLs*: no caching, no `next/image` resizing, and huge pages.
- *Signed URLs*: there is nothing secret to protect.

---

## R9. Product saves, validation and concurrent edits

**Decision**:
- **Schema**: `productInputSchema` in `src/lib/admin/product-input.ts` (pure, Zod) is the single
  definition of FR-008. It reads the limits from `src/lib/catalog/catalog-limits.ts`, which the
  seed schema now uses too (R15). That way a seeded product can always be opened and saved
  unchanged; a unit test runs every seed product through the admin schema.
  Error messages are translation keys, as in `src/lib/auth/schemas.ts`.
- **Price** (`parseMoneyInput` in `src/lib/money.ts`, pure, string arithmetic only):
  - Accepts Latin, Arabic-Indic and Eastern Arabic-Indic digits, and `.` or the Arabic decimal
    separator `٫` (U+066B).
  - At most the currency's fraction digits, taken from
    `Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits`
    (2 for USD, 0 for JPY, 3 for KWD).
  - No grouping separators or signs.
  - The result is > 0 and ≤ 100,000 major units.
  - Converts by joining digit strings, never `Number * 100`, so SC-005 holds.
  - `formatMinorForInput` writes a stored amount back as plain Latin digits for the field.
- **Slug**:
  - With JavaScript, `slugify(nameEn)` suggests a slug while the field is untouched.
  - The server also derives one from the English name when the field arrives empty (no-JS).
  - If the English name has no Latin letters or digits, the field is required with a message.
  - Uniqueness: Prisma error `P2002` on `slug` becomes the field error `slugTaken`.
- **Slug change warning**: when the slug differs from the saved one, a warning appears under the
  field with JavaScript. Without it, a static hint is always shown.
- **Concurrent edits** (FR-013): `products.version` (int, starts at 1) is sent as a hidden field.
  - The save runs `updateMany({ where: { id, version }, data: { …, version: { increment: 1 } } })`
    inside the transaction.
  - If the count is 0, the action checks whether the row still exists and returns `stale` or
    `deleted`, writing nothing.
  - The images and occasion links are replaced in the same transaction only after the guarded
    update succeeds.
- **New products** (FR-011): `position = max(position) + 1` inside the create transaction. A
  concurrent create that collides on the unique `position` gets `P2002` and is retried once.
- **Focus**: as in 007, the form moves focus to the first field with an error after a failed
  submit. Every typed value comes back in the action state.

**Rationale**: the version counter detects any concurrent change, including one to the photos or
occasions, which an `updatedAt` comparison might miss within the same millisecond. Pure
schema and money functions cover FR-028.

**Alternatives considered**:
- *Comparing `updatedAt`*: works, but needs millisecond-exact round-trips through a form.
- *Optimistic locking with an advisory lock*: heavier, for the same result.
- *Float price parsing*: forbidden by constitution VIII.

---

## R10. Deleting a product

**Decision**: `deleteProductAction` runs `prisma.product.delete({ where: { id } })`. The existing
foreign keys do the rest:
- `product_images` and `product_occasions` cascade.
- `cart_items.product_id` and `order_items.product_id` become `NULL`, which 006 and 007 already
  handle (FR-012).

Its photo files become unattached and are swept after 24 hours (R7). Deleting a product that's
already gone returns `deleted` with a translated message.

The confirmation is the two-step form described in R11, naming the product and saying it can't be
undone (US5-1).

**Alternatives considered**:
- *Soft delete (a hidden flag)*: the spec asks for deletion. Every storefront query would need a
  filter, and 006/007 already handle deleted products.

---

## R11. Confirmations without dialogs

**Decision**: deleting a product and changing an order status use a **two-step form driven by the
action state**:
1. The first submit sends `intent=review` and returns `{ status: "confirm", … }` without writing.
2. The page then shows a translated confirmation (for example "Change order K7MQ-4T9D from Pending
   to Delivered?") with **Confirm** (`intent=confirm`) and **Cancel** buttons.
3. Cancel is a link back to the same page, so nothing changes (US5-5).

This works identically with and without JavaScript, because `useActionState` renders the state the
server returned. With JavaScript, focus moves to the confirmation's heading.

**Rationale**: spec Edge Cases requires delete and status changes to work without JavaScript. A
modal dialog would need a separate no-JS page anyway, which means two implementations.

**Alternatives considered**:
- *Radix AlertDialog plus a fallback confirm page*: two paths to build and test.
- *`window.confirm`*: not translatable in the browser chrome, not styleable, and no no-JS path.

---

## R12. The order list

**Decision**: `/admin/orders?status=PENDING|DELIVERED|CANCELLED&q=…&page=N`, parsed by a Zod
schema in which invalid values fall back to the defaults (all statuses, page 1).

- Ordered by `placed_at DESC, id DESC`, 25 per page, with offset pagination and Previous/Next
  links that keep the filters. New indexes: `orders(placed_at DESC)` and
  `orders(status, placed_at DESC)`.
- `q` goes through `normalizeOrderNumberInput` (new, in `order-rules.ts`):
  - It removes spaces and dashes, uppercases, and maps `I`/`L` → `1` and `O` → `0` (Crockford
    decoding, spec Edge Cases).
  - A valid number lists exactly that order (or the empty result). An invalid one shows
    `admin.orders.search.invalid`.
  - The status filter still applies, so a search under "Delivered" for a pending order says so
    instead of hiding why.
- 007's `parseOrderNumberParam` (customer URLs) is left unchanged. The spec's "as on the customer
  side" refers to the shared alphabet. Applying the look-alike mapping to customer URLs too is a
  separate decision, outside this feature.

**Alternatives considered**:
- *Cursor pagination*: the volumes are small (10 orders per customer per day), and page numbers
  are bookmarkable.
- *Redirecting straight to the order on an exact match*: hides the status context. The one-row
  list is just as fast for SC-002 (one click).

---

## R13. Changing an order's status

**Decision**: `changeOrderStatusAction` (two-step, R11). On confirm, one transaction runs:
1. `updateMany({ where: { id, status: expectedStatus }, data: { status: newStatus } })`. A count
   of 0 means another admin changed it first. The action re-reads the order and returns `stale`
   with the current status (US2-6).
2. Insert `order_status_changes` (order, from, to, admin, time) (FR-022).

- Any status can move to any other (spec Edge Cases). The same status is refused as
  `unchanged`.
- Customer order pages are dynamic and read the row, so the new status shows at once (FR-020).
  Moving out of `PENDING` frees the 5-pending limit immediately, because `readOrderLimits` counts
  live rows (SC-008).
- The order page shows the history newest first, with the admin's name, the time and the change.
- The pure rules (`canChangeStatus(from, to)`, the result mapping) live in
  `src/lib/admin/order-status-rules.ts`.

**Rationale**: comparing the expected status is enough here. A change and a change back leave the
order as this admin saw it, so accepting their change is correct.

**Alternatives considered**:
- *A version column on `orders`*: no benefit over the status comparison for a single-field change.

---

## R14. Storefront updates within one minute

**Decision**: after every successful product, category or occasion write, the action calls:
- `updateTag("catalog")`: expires the `unstable_cache` entries for shop, search and filters in
  `queries.ts` at once. This is a Server Action, so the read-your-own-writes form is the right one
  (Next 16 `updateTag` docs).
- `revalidatePath("/[locale]", "layout")`: marks every prerendered storefront page (home,
  categories, occasions, products) stale. Each is re-rendered on its next visit.

**Rationale**:
- Catalog writes are rare (a few a day), so invalidating everything costs little.
- It's simpler and safer than working out which pages each change touches: a price shows on cards
  across categories, occasions, home and search.
- Changes appear on the next visit, well within FR-023's minute.
- A deleted or renamed product's old address re-renders as not found.

**Alternatives considered**:
- *Precise per-path invalidation*: easy to get wrong (for example a renamed slug, or a newly
  featured product), for little gain.
- *Lowering `revalidate` to 60*: more database load all day, and still up to 60 s late.

---

## R15. The sample-data loader after admins (FR-029)

**Decision**: `prisma/seed.ts` becomes create-only.
- **Categories and occasions**: `upsert` with an empty `update`, so missing rows are created and
  existing text is never overwritten. The "park positions at negative numbers" step is removed,
  because existing rows are no longer moved.
- **Products**: loaded only when `product.count() === 0`. Otherwise the script prints "Store
  already has products; sample products skipped." and leaves products and photos alone.
- **Orders**: never touched (already true).

The decision is a pure function, `planSeed({ productCount })`, unit-tested.

**Effects to note**:
- The e2e setup currently re-seeds before each run. It still works, because a fresh test database
  gets the full sample data and a reused one keeps its catalog. Tests that edit catalog text
  restore what they changed (quickstart).
- To reset a development catalog to the sample data, empty the products table, then run the seed.
  The quickstart gives the command.
- The CLAUDE.md note "run `npm run db:seed` again whenever the sample data changes" is replaced:
  after the first deploy, the catalog is managed in the panel.
- The single shared constants file `src/lib/catalog/catalog-limits.ts` aligns the seed limits
  with the admin limits:
  - category and occasion names: 50
  - occasion descriptions: 300
  - product names: 100
  - photo text alternatives: 150
  - care tips: 200

  `catalog-seed.test.ts` checks that the current seed data fits.

**Alternatives considered**: see Clarification Q1 (B: create missing products by slug; C: today's
overwrite; D: refuse once an admin exists).

---

## R16. The admin pages and layout

**Decision**:
- **Routes** live under `src/app/[locale]/admin/` (contracts/routes.md). Products are addressed by
  **id**, not slug, because slugs can change.
- **Rendering**: every page is dynamic (it reads the session) and `noindex, nofollow`
  (`buildPageMetadata({ noIndex: true })`). There is no `loading.tsx`, as in 006/007 R11; links
  into the panel use `PendingLinkIndicator`.
- **Visibility**: the store has no sitemap, and admin pages are not added to `NAV_ITEMS` (FR-006).
- **Layout**: the store's header and footer stay. `admin/layout.tsx` adds a panel heading and a
  sub-navigation (Orders, Products, Categories, Occasions) as an `aria-label`ed `<nav>`. On phones
  it is a horizontally scrollable row of links (FR-026). It does no access checks (R2).
- **Lists** (products, categories, occasions): tables on wide screens, stacked cards on phones,
  using the existing `Card` and theme tokens. Status badges reuse 007's `order-status-badge`.
- **Form controls**: checkboxes, radio groups and selects are **native** `<input>`/`<select>`
  elements styled with the theme tokens, not Radix `Checkbox`/`Select`. Radix renders those as
  buttons that only submit with a form after hydration, which would break the no-JS requirement.
  Text fields use the existing `Input`, `Textarea` and `Label`.
- **Product list**: filtered in memory (`normalizeSearchText` for names in both languages, plus
  `category`), with all products on one page (spec Assumptions).
- **Admin text**: in `messages/{en,ar}.json` under `admin.*`. Product data fields get
  `lang`/`dir`: Arabic inputs use `dir="rtl" lang="ar"` and English inputs `dir="ltr" lang="en"`,
  whatever the panel's language (spec Edge Cases).

**Alternatives considered**:
- *A separate admin layout without the store header*: loses the account menu and language switch,
  and needs its own shell.
- *Routes outside `[locale]`*: the spec requires both languages (Assumptions).

---

## R17. Logging

**Decision**: `src/lib/admin/log.ts` writes one structured line per admin change:
`{ event, outcome, adminId, productId?, orderId?, orderNumber?, fileId?, from?, to? }`.

Events: `product created|updated|deleted`, `category updated`, `occasion updated`,
`photo uploaded|rejected`, `order status changed|stale`, `access refused`. It never logs names,
emails, phones, addresses, gift messages or product text (FR-027).

The role script prints only to the operator's terminal.

---

## R18. Testing strategy

**Unit (Vitest)**, each a pure module (FR-028, constitution IV):
- `admin-access.test.ts`: every `adminAccess` branch, including exactly 12 h and 12 h + 1 ms.
- `money-input.test.ts`: digits in all three scripts, both decimal separators, fraction-digit
  limits for 0/2/3-digit currencies, zero, negatives, grouping, the 100,000 cap, and round trips
  with `formatMinorForInput`.
- `product-input.test.ts`: required fields, length limits, the care-tips rule, lifespan
  ordering, color and occasion lists, photo count 2–8, alt text, slug rules and derivation.
- `photo-rules.test.ts` (pure) and `photo-processing.test.ts`:
  - generates JPEG, PNG, WebP, GIF, too-small, square, landscape and EXIF-rotated images with
    sharp in memory;
  - checks they are accepted or refused, and that the output is 4:5 with metadata stripped.
- `order-status-rules.test.ts`, `order-number-input.test.ts` (look-alike mapping).
- `seed-plan.test.ts` (`planSeed`), plus `catalog-seed.test.ts`, extended so every seed product
  passes `productInputSchema`.

**E2E (Playwright)**, with axe checks on every admin page in both locales (SC-007):
- `admin-access.spec.ts`:
  - logged out, customer, admin and stale admin, for every admin route and a forged action post
    (SC-001);
  - the account-menu link;
  - the role script, granting and revoking.
- `admin-orders.spec.ts`: list, filter, search, detail, status change, stale change, history,
  customer page, pending limit freed (SC-002, SC-008).
- `admin-products.spec.ts`:
  - edit (price shows on the storefront, existing orders keep their price);
  - add with uploads (`setInputFiles` with generated images);
  - delete (404, cart notice, order line kept);
  - stale save.
- `admin-catalog-text.spec.ts`: category and occasion edits, restoring the original text after
  each test.
- `admin-no-js.spec.ts`: with `javaScriptEnabled: false`, edit, upload one photo, reorder by
  number, delete with confirmation, and change status.

The product-changing specs create their own temporary products and run in the existing serial
"catalog-mutating" Playwright project after all other specs (like `cart-limits.spec.ts`), so they
never disturb storefront tests. Helpers in `tests/e2e/helpers/admin.ts` make an admin through the
database and age a session (`UPDATE sessions SET created_at = …`) for the reauth test.
