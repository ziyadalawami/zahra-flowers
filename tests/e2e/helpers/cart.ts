import { createHash, createHmac, randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../../prisma/seed-data/products";
import { cartTotalMinor } from "../../../src/lib/cart/cart-rules";
import { minorToMajor } from "../../../src/lib/money";
import { sql } from "./users";

// specs/006-shopping-cart tasks T015, T026: expected prices and totals from the sample data,
// and database helpers for arranging carts.

const CURRENCY = process.env.STORE_CURRENCY ?? "USD";

function seed(slug: string) {
  const product = PRODUCT_SEEDS.find((item) => item.slug === slug);
  if (!product) throw new Error(`Unknown seed product ${slug}`);
  return product;
}

export function priceOf(slug: string): number {
  return seed(slug).priceMinor;
}

export function nameOf(slug: string, locale: "en" | "ar" = "en"): string {
  const product = seed(slug);
  return locale === "ar" ? product.nameAr : product.nameEn;
}

export function expectedTotalMinor(lines: readonly { slug: string; quantity: number }[]): number {
  return cartTotalMinor(lines.map((line) => ({ unitPriceMinor: priceOf(line.slug), quantity: line.quantity })));
}

/** The text `Price` renders for an amount (same options as `formatStorePrice`). */
export function formatPrice(amountMinor: number, locale: "en" | "ar" = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: CURRENCY, numberingSystem: "latn" }).format(
    minorToMajor(amountMinor, CURRENCY),
  );
}

/** The cart's total quantity as the header reads it (shares the page's cookies). */
export async function cartCount(page: Page): Promise<number> {
  const response = await page.request.get("/api/cart");
  const body = (await response.json()) as { totalQuantity: number };
  return body.totalQuantity;
}

/** The `cart_token` cookie of the page's context, if any. */
export async function guestToken(page: Page): Promise<string | null> {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === "cart_token")?.value ?? null;
}

// --- Database arranging (parameterized SQL only). Used by cart-limits.spec.ts, which runs
// after every other spec (playwright.config.ts) because temporary products appear in the shop. ---

/** SHA-256 of the cookie token, as `hashGuestToken` stores it. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The id of the guest cart behind this page's `cart_token`. */
export async function guestCartId(page: Page): Promise<string> {
  const token = await guestToken(page);
  if (!token) throw new Error("No cart_token cookie");
  const rows = await sql<{ id: string }>("select id from carts where guest_token_hash = $1", [hashToken(token)]);
  if (!rows[0]) throw new Error("No guest cart for this cookie");
  return rows[0].id;
}

/** Creates a temporary product (with one photo) that never collides with the sample data. */
export async function createTempProduct(): Promise<{ id: string; slug: string }> {
  const suffix = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  const id = `e2e-${suffix}`;
  const slug = `e2e-temp-${suffix}`;
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  const position = 1_000_000 + Math.floor(Math.random() * 1_000_000_000);
  await sql(
    `insert into products (id, slug, category_id, position, name_en, name_ar, description_en, description_ar,
       price_minor, scent_level, meaning_en, meaning_ar, care_tips_en, care_tips_ar, lifespan_min, lifespan_max,
       lifespan_unit, colors, featured, stock, updated_at)
     values ($1, $2, $3, $4, $5, $6, 'Temporary.', 'مؤقت.', 1000, 'NONE'::"ScentLevel", 'Test', 'اختبار',
       array['Water'], array['ماء'], 1, 1, 'WEEK'::"LifespanUnit", array['PINK']::"ProductColor"[], false, 20, now())`,
    [id, slug, category.id, position, `Temp ${suffix}`, `مؤقت ${suffix}`],
  );
  await sql(
    `insert into product_images (id, product_id, position, path, alt_en, alt_ar)
     values ($1, $2, 1, $3, 'Temporary', 'مؤقت')`,
    [`${id}-img`, id, `/images/products/${PRODUCT_SEEDS[0].slug}-1.jpg`],
  );
  return { id, slug };
}

/** Sets a product's stock directly (specs/011-product-inventory tasks T004). */
export async function setStock(productIdValue: string, stock: number): Promise<void> {
  await sql("update products set stock = $2 where id = $1", [productIdValue, stock]);
}

/** A product's current stock. */
export async function readStock(productIdValue: string): Promise<number> {
  const [row] = await sql<{ stock: number }>("select stock from products where id = $1", [productIdValue]);
  return row.stock;
}

export async function deleteTempProducts(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await sql("delete from product_images where product_id = any($1)", [ids]);
  await sql("delete from products where id = any($1)", [ids]);
}

export async function productId(slug: string): Promise<string> {
  const [row] = await sql<{ id: string }>("select id from products where slug = $1", [slug]);
  return row.id;
}

/** Puts a line straight into a cart (quantity 1–10). */
export async function insertCartLine(cartId: string, productIdValue: string, quantity = 1): Promise<void> {
  await sql("insert into cart_items (id, cart_id, product_id, quantity) values ($1, $2, $3, $4)", [
    `e2e-${randomBytes(8).toString("hex")}`,
    cartId,
    productIdValue,
    quantity,
  ]);
}

/** The keyed IP hash the app stores on new guest carts (`deviceKey` in throttle-store.ts). */
export function deviceKeyFor(ip: string): string {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(`ip:${ip}`).digest("hex");
}

/** Inserts `count` guest carts created just now for this IP, to reach the creation limit. */
export async function insertGuestCartsForIp(ip: string, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = `e2e-${randomBytes(8).toString("hex")}`;
    await sql("insert into carts (id, guest_token_hash, device_key, updated_at) values ($1, $2, $3, now())", [
      id,
      randomBytes(32).toString("hex"),
      deviceKeyFor(ip),
    ]);
    ids.push(id);
  }
  return ids;
}

export async function deleteCarts(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await sql("delete from carts where id = any($1)", [ids]);
}

/** Adds a product through its product page and waits for the answer (needs JavaScript). */
export async function addFromProductPage(page: Page, slug: string, quantity = 1, locale: "en" | "ar" = "en"): Promise<void> {
  await page.goto(`/${locale}/products/${slug}`);
  await page.locator('[data-slot="cart-toasts"]').waitFor({ state: "attached" });
  await page.locator('[data-slot="add-to-cart"] [data-slot="quantity-input"]').fill(String(quantity));
  const toast = page.locator('[data-slot="cart-toast"]');
  await page.locator('[data-slot="add-to-cart-button"]').click();
  await toast.waitFor({ state: "visible" });
}
