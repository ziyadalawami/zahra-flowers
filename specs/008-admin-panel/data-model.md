# Data Model: Basic Admin Panel

**Feature**: `008-admin-panel` | **Research**: [research.md](./research.md)

There is one migration, `admin_panel`. It must sort after the uncommitted
`20261117120000_occasion_new_home` migration that is already in the working tree. Naming follows
the constitution: Prisma models are PascalCase with camelCase fields, and tables and columns are
snake_case through `@@map`/`@map`.

## Changed models

### User (`users`)

| Field | Type | Notes |
|-------|------|-------|
| `isAdmin` | `Boolean @default(false) @map("is_admin")` | New. Better Auth additional field with `input: false` (R1). Set only by `scripts/admin-role.ts` (FR-005). |

New relations: `photoUploads PhotoFile[]` and `orderStatusChanges OrderStatusChange[]`.

### Product (`products`)

| Field | Type | Notes |
|-------|------|-------|
| `version` | `Int @default(1)` | New. Incremented by every admin save, and compared on save for FR-013 (R9). The seed does not change it. |

Nothing else changes. Every existing field becomes editable through `productInputSchema` (below).

### ProductImage (`product_images`)

| Field | Type | Notes |
|-------|------|-------|
| `fileId` | `String? @unique @map("file_id")` | New. Set for uploaded photos, and null for the existing `public/` sample photos. FK to `photo_files.id` **ON DELETE RESTRICT**, so a photo in use can never be swept (R7). |
| `path` | unchanged | Still the only field readers use. For uploads it is `/media/products/{fileId}.jpg`. |

The migration adds this CHECK by hand:

```sql
CHECK (file_id IS NULL OR path = '/media/products/' || file_id || '.jpg')
```

### Order (`orders`)

New indexes for the admin list (R12): `@@index([placedAt(sort: Desc)])` and
`@@index([status, placedAt(sort: Desc)])`. New relation: `statusChanges OrderStatusChange[]`.

### Category, Occasion

No schema change. Their `nameEn`/`nameAr` and occasion `descriptionEn`/`descriptionAr` become
editable (FR-014, FR-015). `slug` and `position` stay fixed (FR-017).

## New models

### PhotoFile (`photo_files`)

A processed product photo (R4, R5).

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(cuid())` | Used in the public URL. |
| `bytes` | `Bytes` | The JPEG after processing (4:5, at most 1600 × 2000, no metadata). |
| `byteSize` | `Int @map("byte_size")` | CHECK `> 0 AND <= 10485760`. |
| `width` | `Int` | CHECK `width >= 800`. |
| `height` | `Int` | CHECK `height >= 1000`. Width × 5 = height × 4, give or take 1 px of rounding. This is checked in code, not by the database. |
| `createdById` | `String? @map("created_by_id")` | FK to `users.id`, **ON DELETE SET NULL**. Used to count pending uploads per admin (R7). |
| `createdAt` | `DateTime @default(now()) @map("created_at")` | Used by the sweep. |

Indexes: `@@index([createdAt])`, `@@index([createdById, createdAt])`.

**Lifecycle**:
1. Created by an upload (unattached).
2. Attached when a product save creates a `product_images` row with its `fileId`.
3. Becomes unattached again when that row is deleted (photo removed, product deleted).
4. Swept: deleted when unattached for at least 24 hours after its `createdAt` (R7).

The sweep query (Prisma, no raw SQL):

```ts
photoFile.deleteMany({ where: { createdAt: { lt: now - 24h }, productImage: null } })
```

### OrderStatusChange (`order_status_changes`)

One status change made by an admin (FR-022, spec Key Entity).

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(cuid())` | |
| `orderId` | `String @map("order_id")` | FK to `orders.id`, ON DELETE CASCADE. |
| `fromStatus` | `OrderStatus @map("from_status")` | |
| `toStatus` | `OrderStatus @map("to_status")` | CHECK `from_status <> to_status`. |
| `changedById` | `String? @map("changed_by_id")` | FK to `users.id`, ON DELETE SET NULL. Accounts are never deleted today; it's nullable so a later account-deletion feature isn't blocked. |
| `changedAt` | `DateTime @default(now()) @map("changed_at")` | |

Index: `@@index([orderId, changedAt(sort: Desc)])`.

The `OrderStatus` comment in `schema.prisma` ("Staff move orders … directly in the database")
changes to "Admins change it in the admin panel (008)".

## Order status transitions

```text
PENDING ⇄ DELIVERED
PENDING ⇄ CANCELLED
DELIVERED ⇄ CANCELLED
```

Any status can change to any different one, after a confirmation (spec Edge Cases). Only
`PENDING` counts toward the customer's 5-pending limit (007). No message is sent.

## Input shapes (pure, Zod)

The limits come from `src/lib/catalog/catalog-limits.ts`, which both the admin schemas and the
seed schemas use (R15). Text is trimmed, and required text that's empty after trimming is
invalid. Error messages are translation keys under `admin.errors.*`.

### `productInputSchema` (`src/lib/admin/product-input.ts`), FR-008

| Field | Rule |
|-------|------|
| `nameEn`, `nameAr` | Required, 1–100 |
| `descriptionEn`, `descriptionAr` | Required, 1–2,000. Paragraphs are separated by blank lines; line endings are normalized to `\n`. |
| `slug` | 3–80 characters, `SLUG_PATTERN`. Derived from `nameEn` when empty (R9). Must be unique (database). |
| `price` | A string → `parseMoneyInput` → `priceMinor` (> 0, ≤ 100,000 major units) |
| `categoryId` | One of the existing category ids (checked against the database in the action) |
| `occasionIds` | 0–8 distinct existing ids |
| `colors` | 1–8 distinct `ProductColor` values |
| `featured` | Checkbox |
| `scentLevel` | `NONE` \| `LIGHT` \| `MEDIUM` \| `STRONG` |
| `meaningEn`, `meaningAr` | Required, 1–300 |
| `careTipsEn[]`, `careTipsAr[]` | Empty entries are dropped. 1–6 each, each 1–200. **Both lists have the same count** (the error is on `careTipsAr`). |
| `lifespanMin`, `lifespanMax` | Whole numbers 1–999 (Arabic-Indic digits accepted), with `min ≤ max` (the error is on `lifespanMax`) |
| `lifespanUnit` | `DAY` \| `WEEK` \| `MONTH` \| `YEAR` |
| `photos[]` | 2–8 entries. Each has exactly one of `fileId` (new upload) or `imageId` (one of this product's existing images), plus `altEn`/`altAr` (required, 1–150). Order = the list order, or the `position` numbers when they're sent (no-JS); ties keep list order. Entries marked `remove` are dropped before the count check. |
| `version` | Edit only: a positive integer |

### `parseMoneyInput(raw, fractionDigits)` (`src/lib/money.ts`)

The result is `{ minor } | { error: "required" | "format" | "tooManyDecimals" | "zero" | "tooLarge" }`.
It uses string arithmetic only (R9).

| Input (USD) | Result |
|-------------|--------|
| `45` | 4500 |
| `45.5` | 4550 |
| `٤٥٫٥٠` | 4550 |
| `45.505` | `tooManyDecimals` |
| `0` | `zero` |
| `-3` | `format` |
| `1,000` | `format` |
| `100000` | 10000000 |
| `100000.01` | `tooLarge` |

### `categoryInputSchema` and `occasionInputSchema` (`src/lib/admin/catalog-text-input.ts`)

| Field | Rule |
|-------|------|
| `nameEn`, `nameAr` | Required, 1–50 |
| `descriptionEn`, `descriptionAr` (occasions only) | Required, 1–300 |

Every text field an admin types (category and occasion names and descriptions here, and in
`productInputSchema` the names, descriptions, meanings, care tips and photo alt texts) is also
checked against the religious-occasion and birthday word list (FR-017). That list moves from
`tests/unit/content-rules.test.ts` into `src/lib/catalog/content-rules.ts` (pure,
`findReligiousTerm`), and the test imports it from there. A match returns
`admin.errors.religiousOccasion` on that field.

### `orderStatusInputSchema`

`{ orderId, expectedStatus, newStatus, intent: "review" | "confirm" }`, with
`newStatus !== expectedStatus`.

### `orderListQuerySchema`

`{ status?: OrderStatus, q?: string (≤ 20), page: int ≥ 1 (default 1) }`. Invalid values fall back
to the defaults (R12).

## Pure rules (unit-tested)

| Module | Functions |
|--------|-----------|
| `src/lib/admin/access-rules.ts` | `adminAccess({ session, now }) → "ok" \| "login" \| "home" \| "reauth"`, `ADMIN_SESSION_MAX_AGE_MS = 12 h` |
| `src/lib/admin/order-status-rules.ts` | `canChangeStatus(from, to)`, `ORDER_STATUSES` |
| `src/lib/admin/photo-rules.ts` | `ACCEPTED_PHOTO_FORMATS`, `MAX_PHOTO_BYTES = 10 MiB`, `MIN_PHOTO_WIDTH/HEIGHT`, `cropBox(width, height) → { left, top, width, height }`, `outputSize(cropBox)`, `MAX_PENDING_UPLOADS = 40` |
| `src/lib/admin/slugify.ts` | `slugify(nameEn)`: Latin letters and digits, with diacritics removed |
| `src/lib/checkout/order-rules.ts` | + `normalizeOrderNumberInput(raw)` |
| `src/lib/money.ts` | + `parseMoneyInput`, `formatMinorForInput`, `currencyFractionDigits(currency)` |
| `prisma/seed-plan.ts` | `planSeed({ productCount }) → { loadProducts: boolean }` |

## Read models

- **AdminProductRow**: id, slug, main photo path and alt (in the panel's language), name in the
  panel's language plus both names for search, category name, `priceMinor`, featured, position.
- **AdminProductForm**: every field of the product with both languages, `version`, and the photos
  with `imageId`, path, `altEn` and `altAr`.
- **AdminCategoryRow** / **AdminOccasionRow**: id, slug, position, names, descriptions (occasions)
  and `productCount` (`_count`), FR-016.
- **AdminOrderRow**: id, order number, `placedAt`, `deliveryDate`, recipient name, `totalMinor`,
  currency, status.
- **AdminOrderDetail**: 007's `OrderRow` (lines, recipient, address, gift message, payment method),
  plus `user.name`, `user.email` and the status changes (newest first) with each admin's name.
