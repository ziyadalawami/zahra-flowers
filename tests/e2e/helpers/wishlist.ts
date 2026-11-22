import type { Page } from "@playwright/test";
import { expect, sql } from "./users";

// specs/016-wishlist tasks T015, T023, T030, T031: shared helpers for the wishlist specs.

export function card(page: Page, slug: string) {
  return page.locator(`[data-slot="product-card"][data-product-slug="${slug}"]`);
}

/** The heart button on a product card. */
export function cardHeart(page: Page, slug: string) {
  return card(page, slug).locator('[data-slot="wishlist-heart-button"]');
}

/** The heart button on a product page (there is exactly one). */
export function pageHeart(page: Page) {
  return page.locator('[data-slot="wishlist-heart"][data-variant="page"] [data-slot="wishlist-heart-button"]');
}

export const TOAST = '[data-slot="cart-toast"]';

/**
 * Waits until client components are interactive and the saved hearts are known: the toast
 * viewport only exists after hydration, and the provider reads the saved list right after.
 */
export async function waitForHearts(page: Page) {
  await expect(page.locator('[data-slot="cart-toasts"]')).toBeAttached();
  await page.waitForFunction(() => document.readyState === "complete");
  await page.waitForLoadState("networkidle");
}

/** The saved product slugs of an account, newest first, straight from the database. */
export async function savedSlugs(email: string): Promise<string[]> {
  const rows = await sql<{ slug: string }>(
    `select p.slug from wishlist_items w
       join users u on u.id = w.user_id
       join products p on p.id = w.product_id
      where u.email = $1
      order by w.created_at desc, w.id desc`,
    [email.toLowerCase()],
  );
  return rows.map((row) => row.slug);
}

/**
 * Saves products straight into an account's wishlist, the first slug newest (so the page lists
 * them in the given order).
 */
export async function insertSaved(email: string, slugs: readonly string[]): Promise<void> {
  const now = Date.now();
  for (const [index, slug] of slugs.entries()) {
    await sql(
      `insert into wishlist_items (id, user_id, product_id, created_at)
       select $1, u.id, p.id, $4::timestamp from users u, products p where u.email = $2 and p.slug = $3`,
      [
        `e2e-w-${now}-${index}-${Math.random().toString(36).slice(2, 8)}`,
        email.toLowerCase(),
        slug,
        new Date(now - index * 1000).toISOString().replace("Z", ""),
      ],
    );
  }
}

/** Fills an account's wishlist with `count` temporary entries pointing at the given product ids. */
export async function insertSavedByIds(email: string, productIds: readonly string[]): Promise<void> {
  await sql(
    `insert into wishlist_items (id, user_id, product_id)
     select 'e2e-wf-' || p.id || '-' || u.id, u.id, p.id from users u, products p
      where u.email = $1 and p.id = any($2)`,
    [email.toLowerCase(), productIds],
  );
}
