# Data Model: Shopping Cart

Phase 1 output for [plan.md](./plan.md). One new migration, `cart`, adds two tables and one enum.
Existing tables are unchanged except for the new back-relations on `User` and `Product` (no
column changes).

## Prisma schema additions

```prisma
/// Notices waiting to be shown on the cart page (research R6). Cleared when shown.
enum CartNotice {
  MERGE_QUANTITY_CAPPED
  MERGE_LINES_DROPPED

  @@map("cart_notice")
}

/// A shopper's cart (spec Key Entities). Exactly one owner: a user, or a guest token.
model Cart {
  id             String       @id @default(cuid())
  /// Set for an account cart; at most one cart per user (FR-024).
  userId         String?      @unique @map("user_id")
  /// SHA-256 (hex) of the guest cookie token; set for a guest cart (research R4).
  guestTokenHash String?      @unique @map("guest_token_hash")
  /// Cleared only by dismissCartNoticesAction (research R13).
  pendingNotices CartNotice[] @default([]) @map("pending_notices")
  /// Guest carts only: keyed HMAC of the client IP that created the cart, for the creation limit
  /// (research R4). Null for account carts.
  deviceKey      String?      @map("device_key")
  createdAt      DateTime     @default(now()) @map("created_at")
  /// Bumped on every change; guest carts older than 30 days are stale (FR-023).
  updatedAt      DateTime     @updatedAt @map("updated_at")

  user  User?      @relation(fields: [userId], references: [id], onDelete: Cascade)
  items CartItem[]

  @@index([guestTokenHash, updatedAt])
  @@index([deviceKey, createdAt])
  @@map("carts")
}

/// One product in a cart (spec Key Entities). No price is stored (Edge Cases, FR-017).
model CartItem {
  id        String   @id @default(cuid())
  cartId    String   @map("cart_id")
  /// Null once the product is deleted; reads leave such lines out, and dismissing the cart
  /// notices deletes them (research R9).
  productId String?  @map("product_id")
  /// 1–10 (CHECK in the migration; FR-015).
  quantity  Int
  /// When the product was first added; lines are shown in this order (FR-007).
  addedAt   DateTime @default(now()) @map("added_at")

  cart    Cart     @relation(fields: [cartId], references: [id], onDelete: Cascade)
  product Product? @relation(fields: [productId], references: [id], onDelete: SetNull)

  @@unique([cartId, productId])
  @@index([cartId, addedAt])
  @@map("cart_items")
}
```

Back-relations: `User.cart Cart?` and `Product.cartItems CartItem[]`.

## Migration SQL beyond what Prisma generates

Added by hand to the generated `migration.sql`, as the 004 and 005 migrations do:

```sql
-- Exactly one owner per cart (spec Key Entities).
ALTER TABLE "carts" ADD CONSTRAINT "carts_one_owner"
  CHECK (("user_id" IS NULL) <> ("guest_token_hash" IS NULL));

-- Quantity 1–10 (FR-015). Kept in step with MAX_QUANTITY_PER_PRODUCT in cart-rules.ts.
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_quantity_range"
  CHECK ("quantity" BETWEEN 1 AND 10);
```

The 50-line limit (FR-016) is enforced in `cart-store.ts`, not by a constraint, because it is a
count across rows.

## Validation rules

| Rule | Where | Source |
|------|-------|--------|
| Quantity is an integer 1–10; Arabic-Indic digits accepted | `quantitySchema` (Zod) in every action; DB CHECK | FR-011, FR-015 |
| Product id must exist when adding | `cart-store.addItem` looks the product up; unknown → `productNotFound`, nothing written | FR-019, Edge Cases |
| At most 50 lines (lines without a product don't count); adding more of an existing product is still allowed | `cart-store.addItem` in its transaction | FR-016 |
| At most 30 new guest carts per `deviceKey` per hour | `cart-store.addItem` before creating a guest cart → `tooManyCarts` | Edge Cases, research R4 |
| Reads never write | `readCartSummary`, `readCartRows` and `GET /api/cart` only read; stale guest carts are treated as missing | research R4, R9 |
| One line per product | `@@unique([cartId, productId])` + atomic upsert | FR-003, research R8 |
| One cart per user; one owner per cart | `userId @unique`; `carts_one_owner` CHECK | FR-024, FR-027 |
| Changes only touch the caller's own cart | every write is scoped by the cart id resolved from the session or cookie, never by an id from the form | FR-027 |
| Prices never come from the client | actions accept only `productId` and `quantity` | FR-017 |

## Lifecycle

```text
(no cart) ──first add as guest──▶ guest cart ──login──▶ merged into account cart, guest cart deleted
    │                                │                    (merge failed: guest cart and cookie kept)
    │                                └─30 days without change──▶ stale: read as missing; deleted by
    │                                                            the next action or creation sweep
    │
    └──first add while logged in──▶ account cart ──logout──▶ stays saved; device has no cart
                                         │
                                         └─user deleted──▶ deleted (Cascade)
```

A line is created by an add, changed by add or set-quantity, and deleted by remove or by its
cart's deletion. When its product is deleted it becomes a line without a product, hidden from
every read, and is deleted when the shopper dismisses the cart notices.

## Read models

Returned by `src/lib/cart/cart-store.ts` (server-only) and localized by
`src/lib/cart/localize-cart.ts`:

```ts
type CartLineView = {
  productId: string;
  slug: string;
  name: string;               // current locale only
  mainImage: { path: string; alt: string };
  unitPriceMinor: number;     // current product price
  quantity: number;           // 1–10
  lineTotalMinor: number;     // unitPriceMinor × quantity
};

type CartView = {
  lines: CartLineView[];      // addedAt order
  totalQuantity: number;
  totalMinor: number;
  notices: CartPageNotice[];  // "productsRemoved" (with count) | "mergeQuantityCapped" | "mergeLinesDropped"
};

type CartSummary = { totalQuantity: number }; // GET /api/cart and action results
```

## Pure functions (`src/lib/cart/cart-rules.ts`)

| Function | Behaviour |
|----------|-----------|
| `addQuantity(current, added)` | `{ quantity: min(current + added, 10), capped }` |
| `lineTotalMinor(unitPriceMinor, quantity)` | integer product; throws on unsafe integers |
| `cartTotalMinor(lines)` | integer sum of line totals |
| `totalQuantity(lines)` | sum of quantities |
| `formatBadgeCount(total, format)` | `null` for 0, the formatted number up to 99, the formatted "99+" above |
| `mergeCartLines(account, guest)` | FR-025: union by product, quantities added and capped at 10, account lines first, then guest lines in `addedAt` order until 50; returns `{ lines, quantityCapped, linesDropped }` |
