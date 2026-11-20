import { randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { generateOrderNumber } from "../../../src/lib/checkout/order-rules";
import { createTempProduct, deleteTempProducts } from "./admin";
import { sql } from "./users";

// specs/010-product-extras tasks T026: temporary products and orders for the listing specs.
// They run in the serial `catalog-mutating` project, because they change what the shop lists.

export type TempListingProduct = { id: string; slug: string; position: number; priceMinor: number };

type ProductOverrides = {
  /** Price in minor units for the product at this index. */
  priceMinor?: (index: number) => number;
  /** Link every product to this occasion. */
  occasionSlug?: string;
};

/** Creates `count` temporary products, returned in the store's order (by position). */
export async function createTempProducts(count: number, overrides: ProductOverrides = {}): Promise<TempListingProduct[]> {
  const created: TempListingProduct[] = [];
  for (let index = 0; index < count; index += 1) {
    const { id, slug } = await createTempProduct();
    const priceMinor = overrides.priceMinor?.(index) ?? 2500;
    const [row] = await sql<{ position: number }>(
      "update products set price_minor = $2 where id = $1 returning position",
      [id, priceMinor],
    );
    if (overrides.occasionSlug) {
      await sql(
        "insert into product_occasions (product_id, occasion_id) select $1, id from occasions where slug = $2",
        [id, overrides.occasionSlug],
      );
    }
    created.push({ id, slug, position: row.position, priceMinor });
  }
  return created.sort((a, b) => a.position - b.position);
}

export async function deleteListingProducts(products: readonly { id: string }[]): Promise<void> {
  await deleteTempProducts(products.map((product) => product.id));
}

/**
 * Inserts one order for the account with a single line, placed `daysAgo` days ago. Returns the
 * order number. `quantity` is 1–10 (the order line CHECK).
 */
export async function createOrderWithLine(
  email: string,
  productId: string,
  quantity: number,
  { status = "PENDING", daysAgo = 0 }: { status?: "PENDING" | "DELIVERED" | "CANCELLED"; daysAgo?: number } = {},
): Promise<string> {
  const [user] = await sql<{ id: string }>("select id from users where email = $1", [email.toLowerCase()]);
  if (!user) throw new Error(`No user ${email}`);
  const orderNumber = generateOrderNumber(randomInt);
  const [order] = await sql<{ id: string }>(
    `insert into orders (id, order_number, checkout_key, user_id, status, payment_method, currency, total_minor,
       subtotal_minor, recipient_name, recipient_phone, recipient_is_buyer, address_street, address_area, address_city,
       delivery_date, placed_on_store_date, placed_at, updated_at)
     values (gen_random_uuid()::text, $1, gen_random_uuid()::text, $2, $3::order_status, 'CASH_ON_DELIVERY', $4,
       $5, $5, 'Test Recipient', '+966500000000', false, '1 Test Street', 'Test Area', 'Test City',
       (now() - make_interval(days => $6))::date, (now() - make_interval(days => $6))::date,
       now() - make_interval(days => $6), now())
     returning id`,
    [orderNumber, user.id, status, process.env.STORE_CURRENCY ?? "USD", 2500 * quantity, daysAgo],
  );
  await sql(
    `insert into order_items (id, order_id, product_id, name_en, name_ar, unit_price_minor, quantity, position)
     values (gen_random_uuid()::text, $1, $2, 'Temp', 'مؤقت', 2500, $3, 1)`,
    [order.id, productId, quantity],
  );
  return orderNumber;
}

export async function deleteOrders(orderNumbers: readonly string[]): Promise<void> {
  if (orderNumbers.length === 0) return;
  await sql("delete from orders where order_number = any($1)", [orderNumbers]);
}

/**
 * Expires the shop's cached catalog (tag `catalog`, 5 minutes) by saving the first category
 * unchanged in the admin panel, which calls `revalidateCatalog()`. Products written by SQL only
 * show in the shop after this. `page` must be logged in as an admin.
 */
export async function refreshCatalogCache(page: Page): Promise<void> {
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  await page.goto(`/en/admin/categories/${category.id}`);
  await page.locator('[data-slot="catalog-text-form"]').getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: /saved/i })).toBeVisible();
}
