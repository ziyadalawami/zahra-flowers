import type { Page } from "@playwright/test";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { expect, test } from "./helpers/users";

// specs/004-product-catalog US2 (product page) and US3 (flower info).

const CARD = '[data-slot="product-card"]';
const PHOTO = '[data-slot="product-gallery-photo"]';
const NOTICE = '[data-slot="add-to-cart-notice"]';

function seed(slug: string) {
  const product = PRODUCT_SEEDS.find((item) => item.slug === slug);
  if (!product) {
    throw new Error(`No seed product ${slug}`);
  }
  return product;
}

const PRODUCT = seed("tulip-carnival");
const CATEGORY = CATEGORY_SEEDS.find((category) => category.slug === PRODUCT.categorySlug)!;

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("product page (US2)", () => {
  test("a shop card opens its product, with the same price", async ({ page }) => {
    await page.goto("/en/shop");
    const card = page.locator(CARD, { hasText: PRODUCT.nameEn });
    const price = await card.locator('[data-slot="price"]').innerText();
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/en/products/${PRODUCT.slug}$`));

    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCT.nameEn);
    await expect(main.locator('[data-slot="price"]')).toHaveText(price);
    for (const paragraph of PRODUCT.descriptionEn.split("\n\n")) {
      await expect(main.getByText(paragraph, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("banner").getByRole("link", { name: "Shop" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("thumbnails change the large photo by click and by keyboard", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    const gallery = page.getByRole("group", { name: "Product photos" });
    const thumbnails = gallery.getByRole("button");
    await expect(thumbnails).toHaveCount(PRODUCT.images.length);
    const photo = gallery.locator(PHOTO);
    await expect(photo).toHaveAttribute("alt", PRODUCT.images[0].altEn);
    await expect(thumbnails.first()).toHaveAttribute("aria-current", "true");

    await gallery.getByRole("button", { name: "Show photo 2 of 2" }).click();
    await expect(photo).toHaveAttribute("alt", PRODUCT.images[1].altEn);
    await expect(thumbnails.nth(1)).toHaveAttribute("aria-current", "true");
    await expect(thumbnails.first()).not.toHaveAttribute("aria-current", "true");
    await expect(gallery.getByRole("status")).toHaveText("Photo 2 of 2");

    await thumbnails.first().focus();
    await page.keyboard.press("Enter");
    await expect(photo).toHaveAttribute("alt", PRODUCT.images[0].altEn);
    await page.keyboard.press("Tab");
    await expect(thumbnails.nth(1)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(photo).toHaveAttribute("alt", PRODUCT.images[1].altEn);
  });

  test("the category link opens the category", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    const link = page.getByRole("link", { name: `Back to ${CATEGORY.nameEn}` });
    await expect(link).toHaveAttribute("href", `/en/shop/${CATEGORY.slug}`);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/en/shop/${CATEGORY.slug}$`));
  });

  test("Add to cart only shows a notice: no request, and the cart is unchanged", async ({ page }) => {
    await page.goto("/en/cart");
    const cartBefore = await page.getByRole("main").innerText();

    await page.goto(`/en/products/${PRODUCT.slug}`);
    await page.waitForLoadState("networkidle");
    const notice = page.locator(NOTICE);
    await expect(notice).toBeEmpty();

    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(notice).toHaveText("Ordering isn't available yet. Please check back soon.");
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    await expect(page).toHaveURL(new RegExp(`/en/products/${PRODUCT.slug}$`));

    await page.goto("/en/cart");
    expect(await page.getByRole("main").innerText()).toBe(cartBefore);
  });

  test("the language switch keeps the product and shows it in Arabic", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    await page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" }).click();
    await expect(page).toHaveURL(new RegExp(`/ar/products/${PRODUCT.slug}$`));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(PRODUCT.nameAr);
    await page.getByRole("button", { name: "أضف إلى السلة" }).click();
    await expect(page.locator(NOTICE)).toHaveText("الطلب غير متاح حاليًا. يُرجى العودة قريبًا.");
  });

  for (const slug of ["nothing", "Bad_Slug"]) {
    test(`/en/products/${slug} is a translated 404`, async ({ page }) => {
      const response = await page.goto(`/en/products/${slug}`);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
    });
  }

  for (const locale of ["en", "ar"]) {
    for (const width of [360, 1280]) {
      test(`/${locale} product page has no horizontal scroll at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${locale}/products/${PRODUCT.slug}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoHorizontalScroll(page);
      });
    }
  }

  test("has hreflang links and a link preview photo", async ({ page }) => {
    await page.goto(`/en/products/${PRODUCT.slug}`);
    for (const locale of ["en", "ar"]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${locale}"]`)).toHaveAttribute(
        "href",
        new RegExp(`/${locale}/products/${PRODUCT.slug}$`),
      );
    }
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toMatch(/^https?:\/\//);
    expect(image?.endsWith(PRODUCT.images[0].path)).toBe(true);
    await expect(page).toHaveTitle(`${PRODUCT.nameEn} | Flower Store`);
  });
});

test.describe("flower info (US3)", () => {
  const TEXT = {
    en: {
      title: "Flower info",
      terms: ["Scent", "Meaning", "Care tips", "How long it lasts"],
      scent: { NONE: "No scent", LIGHT: "Light", MEDIUM: "Medium", STRONG: "Strong" },
    },
    ar: {
      title: "معلومات الزهور",
      terms: ["الرائحة", "المعنى", "نصائح العناية", "مدة بقائها"],
      scent: { NONE: "بلا رائحة", LIGHT: "خفيفة", MEDIUM: "متوسطة", STRONG: "قوية" },
    },
  } as const;

  /** One product per category: [slug, English lifespan, Arabic lifespan]. */
  const SAMPLES = [
    ["tulip-carnival", "5–7 days", "من 5 إلى 7 أيام"],
    ["coral-garden-rose", "7 days", "7 أيام"],
    ["zebra-haworthia-pot", "5–10 years", "من 5 إلى 10 سنوات"],
    ["keepsake-flower-box", "6–12 months", "من 6 إلى 12 شهرًا"],
  ] as const;

  for (const [slug, lifespanEn, lifespanAr] of SAMPLES) {
    for (const locale of ["en", "ar"] as const) {
      test(`${slug} shows its four facts in order (${locale})`, async ({ page }) => {
        const product = seed(slug);
        const text = TEXT[locale];
        await page.goto(`/${locale}/products/${slug}`);

        const section = page.locator('[data-slot="flower-info"]');
        await expect(section.getByRole("heading", { level: 2 })).toHaveText(text.title);
        await expect(section.locator("dt")).toHaveText([...text.terms]);

        const values = section.locator("dd");
        await expect(values.nth(0)).toHaveText(text.scent[product.scentLevel]);
        await expect(values.nth(1)).toHaveText(locale === "en" ? product.meaningEn : product.meaningAr);
        await expect(values.nth(2).getByRole("listitem")).toHaveText(
          locale === "en" ? product.careTipsEn : product.careTipsAr,
        );
        await expect(values.nth(3)).toHaveText(locale === "en" ? lifespanEn : lifespanAr);
      });
    }
  }
});
