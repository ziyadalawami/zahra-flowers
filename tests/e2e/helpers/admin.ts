import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { PRODUCT_SEEDS } from "../../../prisma/seed-data/products";
import { logIn, signUpAndVerify, sql } from "./users";

// specs/008-admin-panel research R18: arranging admin state through the database.

/** Gives an existing account the admin role, as `npm run admin:grant` would. */
export async function makeAdmin(email: string): Promise<void> {
  await sql("update users set is_admin = true where email = $1", [email.toLowerCase()]);
}

export async function removeAdmin(email: string): Promise<void> {
  await sql("update users set is_admin = false where email = $1", [email.toLowerCase()]);
}

/** Moves every session of the account `hours` into the past (the 12-hour rule, FR-003a). */
export async function ageSessions(email: string, hours: number): Promise<void> {
  await sql(
    `update sessions set created_at = now() - make_interval(hours => $2)
     where user_id = (select id from users where email = $1)`,
    [email.toLowerCase(), hours],
  );
}

/** Signs up a verified account, makes it an admin and logs in. */
export async function signUpAdminAndLogIn(page: Page, name = "Admin"): Promise<{ email: string; id: string }> {
  const account = await signUpAndVerify(page, { name });
  await makeAdmin(account.email);
  await logIn(page, { email: account.email });
  const [row] = await sql<{ id: string }>("select id from users where email = $1", [account.email.toLowerCase()]);
  return { email: account.email, id: row.id };
}

/** A photo generated in memory: a soft diagonal gradient, so the 4:5 crop is visible. */
export async function makePhoto({
  width,
  height,
  format = "jpeg",
}: {
  width: number;
  height: number;
  format?: "jpeg" | "png" | "webp" | "gif";
}): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f6d6dc"/><stop offset="1" stop-color="#8fae8b"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#d9738b"/>
  </svg>`;
  return sharp(Buffer.from(svg)).toFormat(format).toBuffer();
}

/** A product the admin specs may change and delete: two sample photos (the second is the hover), both languages. */
export async function createTempProduct(): Promise<{ id: string; slug: string; nameEn: string; nameAr: string }> {
  const suffix = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  // Shaped like a cuid (lowercase letters and digits), as the admin routes require.
  const id = `e2eadmin${suffix.replace("-", "")}`;
  const slug = `e2e-admin-${suffix}`;
  const nameEn = `Admin temp ${suffix}`;
  const nameAr = `منتج مؤقت ${suffix}`;
  const [category] = await sql<{ id: string }>("select id from categories order by position limit 1");
  const position = 1_000_000 + Math.floor(Math.random() * 1_000_000_000);
  await sql(
    `insert into products (id, slug, category_id, position, name_en, name_ar, description_en, description_ar,
       price_minor, scent_level, meaning_en, meaning_ar, care_tips_en, care_tips_ar, lifespan_min, lifespan_max,
       lifespan_unit, colors, featured, stock, updated_at)
     values ($1, $2, $3, $4, $5, $6, 'A temporary product.', 'منتج مؤقت للاختبار.', 2500, 'LIGHT'::"ScentLevel",
       'Gratitude', 'الامتنان', array['Trim the stems', 'Change the water'], array['قصّ السيقان', 'غيّر الماء'],
       5, 7, 'DAY'::"LifespanUnit", array['PINK']::"ProductColor"[], false, 20, now())`,
    [id, slug, category.id, position, nameEn, nameAr],
  );
  for (const n of [1, 2]) {
    await sql(
      `insert into product_images (id, product_id, position, path, alt_en, alt_ar, is_hover)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [`${id}-img-${n}`, id, n, `/images/products/${PRODUCT_SEEDS[0].slug}-${n}.jpg`, `Photo ${n}`, `صورة ${n}`, n === 2],
    );
  }
  return { id, slug, nameEn, nameAr };
}

/** Deletes products (photos and occasion links cascade; cart and order lines lose the link). */
export async function deleteTempProducts(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await sql("delete from products where id = any($1)", [ids]);
}

export async function productBySlug(slug: string) {
  const [row] = await sql<{
    id: string;
    price_minor: number;
    name_en: string;
    name_ar: string;
    version: number;
    stock: number;
  }>(
    "select id, price_minor, name_en, name_ar, version, stock from products where slug = $1",
    [slug],
  );
  return row ?? null;
}
