import { randomInt, randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import sharp from "sharp";
import { addDays } from "../../../src/lib/checkout/delivery-date";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { createTempProduct, deleteTempProducts } from "./admin";
import { currentWindow } from "./checkout";
import { sql } from "./users";

/**
 * Arranging reviews in the e2e specs (specs/017-product-reviews tasks T025).
 *
 * Product, shop and category pages are prerendered or cached for 300 s, so a direct database write
 * is invisible on a page that was already rendered. Two rules follow:
 * - **Fresh product per test**: `reviewProduct()` creates a product after the build. Its page is
 *   rendered on its first visit, so reviews inserted **before the first visit** appear there.
 * - **Listings go through a refresh**: shop, category and home cards come from caches shared by
 *   every product. Tests that check a card (or change reviews after the product page was first
 *   visited) publish, take down or delete the last review through the UI, which calls
 *   `revalidateCatalog()`, then reload.
 */

export type ReviewProduct = Awaited<ReturnType<typeof createTempProduct>>;

const created: string[] = [];

/** A fresh product for one test (two photos, in stock). Remove them with `cleanUpReviewProducts`. */
export async function reviewProduct(): Promise<ReviewProduct> {
  const product = await createTempProduct();
  created.push(product.id);
  return product;
}

/** Deletes the products made by `reviewProduct` (reviews, photos and order links go with them). */
export async function cleanUpReviewProducts(): Promise<void> {
  await deleteTempProducts(created.splice(0));
}

/**
 * A verified customer who only writes reviews in a test (no password, never logs in). Faster than
 * signing up through the UI when a test needs many reviewers. Returns the email.
 */
export async function insertReviewer(name: string): Promise<{ email: string }> {
  const email = `reviewer-${randomUUID()}@example.test`;
  await sql(
    `insert into users (id, name, email, email_verified, locale, updated_at) values ($1, $2, $3, true, 'en', now())`,
    [`e2erev${randomUUID().replace(/-/g, "")}`, name, email],
  );
  return { email };
}

async function userId(email: string): Promise<string> {
  const [user] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  if (!user) throw new Error(`No user ${email}`);
  return user.id;
}

/**
 * Inserts an order for the customer with one line of the product, in the given status (Delivered
 * by default, which makes the customer eligible to review it). Returns the order number.
 */
export async function orderFor(
  email: string,
  productId: string,
  { status = "DELIVERED" }: { status?: "PENDING" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED" } = {},
): Promise<string> {
  const id = randomUUID();
  const orderNumber = generateOrderNumber(randomInt);
  const yesterday = addDays(currentWindow().today, -1);
  const paid = status === "DELIVERED";
  await sql(
    `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, payment_status, paid_at,
       currency, total_minor, subtotal_minor, recipient_name, recipient_phone, recipient_is_buyer, address_street,
       address_area, address_city, delivery_date, placed_on_store_date, placed_at, updated_at, stock_held)
     values ($1, $2, gen_random_uuid()::text, $3, $4::order_status, 'CASH_ON_DELIVERY', $5::payment_status, $6,
       $7, 2500, 2500, 'Test Recipient', '+966500000000', true, '1 Test Street', 'Test Area', 'Test City',
       $8::date, $8::date, now() - interval '1 day', now(), false)`,
    [
      id,
      orderNumber,
      await userId(email),
      status,
      paid ? "PAID" : "UNPAID",
      paid ? new Date() : null,
      process.env.STORE_CURRENCY ?? "USD",
      yesterday,
    ],
  );
  await sql(
    `insert into order_items (id, order_id, product_id, name_en, name_ar, unit_price_minor, quantity, position)
     select gen_random_uuid()::text, $1, p.id, p.name_en, p.name_ar, 2500, 1, 1 from products p where p.id = $2`,
    [id, productId],
  );
  return orderNumber;
}

/** A valid photo for uploads and inserts: a 900 × 1200 JPEG. */
export async function reviewPhotoFixture(color = "#c96f8f"): Promise<Buffer> {
  return sharp({ create: { width: 900, height: 1200, channels: 3, background: color } }).jpeg().toBuffer();
}

/** Recounts the product's published reviews, like the app's recomputeProductRating. */
export async function recomputeRating(productId: string): Promise<void> {
  await sql(
    `update products set
       rating_count = (select count(*)::int from reviews where product_id = $1 and status = 'PUBLISHED'),
       rating_sum = (select coalesce(sum(rating), 0)::int from reviews where product_id = $1 and status = 'PUBLISHED')
     where id = $1`,
    [productId],
  );
}

export type InsertedReview = { id: string; photoIds: string[] };

/**
 * Inserts a review directly (and its photos), recounting the product's rating when it is
 * published. Mind the rules in this file's comment: insert before the product page's first visit.
 */
export async function insertReview({
  email,
  productId,
  rating,
  body,
  status = "PENDING",
  photos = 0,
  photoState = status === "PUBLISHED" ? "APPROVED" : "PENDING",
  publishedAt = new Date(),
}: {
  email: string;
  productId: string;
  rating: number;
  body: string;
  status?: "PENDING" | "PUBLISHED" | "REJECTED";
  photos?: number;
  photoState?: "PENDING" | "APPROVED" | "REJECTED";
  publishedAt?: Date;
}): Promise<InsertedReview> {
  const id = `rev${randomUUID().replace(/-/g, "").slice(0, 22)}`;
  await sql(
    `insert into reviews (id, user_id, product_id, rating, body, status, reject_reason, submitted_at, published_at, updated_at)
     values ($1, $2, $3, $4, $5, $6::review_status, $7::review_reject_reason, now(), $8, now())`,
    [
      id,
      await userId(email),
      productId,
      rating,
      body,
      status,
      status === "REJECTED" ? "SPAM" : null,
      status === "PUBLISHED" ? publishedAt : null,
    ],
  );
  const photoIds: string[] = [];
  for (let n = 1; n <= photos; n += 1) {
    const photoId = `rph${randomUUID().replace(/-/g, "").slice(0, 22)}`;
    const bytes = await reviewPhotoFixture();
    await sql(
      `insert into review_photos (id, review_id, position, state, bytes, byte_size, width, height, thumb_bytes, thumb_width, thumb_height)
       values ($1, $2, $3, $4::review_photo_state, $5, $6, 900, 1200, $5, 900, 1200)`,
      [photoId, id, n, photoState, bytes, bytes.byteLength],
    );
    photoIds.push(photoId);
  }
  if (status === "PUBLISHED") await recomputeRating(productId);
  return { id, photoIds };
}

export async function reviewRow(id: string) {
  const [row] = await sql<{ status: string; rating: number; version: number; reject_reason: string | null }>(
    "select status::text as status, rating, version, reject_reason::text as reject_reason from reviews where id = $1",
    [id],
  );
  return row ?? null;
}

export async function productRating(productId: string): Promise<{ count: number; sum: number }> {
  const [row] = await sql<{ rating_count: number; rating_sum: number }>(
    "select rating_count, rating_sum from products where id = $1",
    [productId],
  );
  return { count: row.rating_count, sum: row.rating_sum };
}

/** The reviews section of a product page. */
export function reviewsSection(page: Page): Locator {
  return page.locator("section#reviews");
}

/** A product card by slug. */
export function productCard(page: Page, slug: string): Locator {
  return page.locator(`[data-slot="product-card"][data-product-slug="${slug}"]`);
}
