import { describe, expect, it } from "vitest";
import { languageAlternates } from "@/lib/seo/language-alternates";
import { buildRobots, buildSitemap, STATIC_SITEMAP_PATHS } from "@/lib/seo/sitemap-rules";

const ORIGIN = "https://zahra.example";
const DAY = new Date("2026-12-01T00:00:00Z");

describe("languageAlternates", () => {
  it("lists both languages and the English page as x-default", () => {
    expect(languageAlternates("/shop")).toEqual({ en: "/en/shop", ar: "/ar/shop", "x-default": "/en/shop" });
  });

  it("maps the home page to the bare locale path", () => {
    expect(languageAlternates("/")).toEqual({ en: "/en", ar: "/ar", "x-default": "/en" });
  });
});

describe("buildSitemap", () => {
  const sitemap = buildSitemap(ORIGIN, {
    categories: [{ slug: "bouquets", updatedAt: DAY }],
    occasions: [{ slug: "wedding", updatedAt: DAY }],
    products: [
      { slug: "tulip-carnival", updatedAt: DAY, mainImagePath: "/images/products/tulip-carnival-1.jpg" },
      { slug: "no-photo", updatedAt: DAY, mainImagePath: null },
    ],
  });
  const urls = sitemap.map((entry) => entry.url);

  it("has every page once in each language", () => {
    const pages = STATIC_SITEMAP_PATHS.length + 4;
    expect(sitemap).toHaveLength(pages * 2);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain(`${ORIGIN}/en`);
    expect(urls).toContain(`${ORIGIN}/ar/shop/bouquets`);
    expect(urls).toContain(`${ORIGIN}/en/occasions/wedding`);
    expect(urls).toContain(`${ORIGIN}/ar/products/tulip-carnival`);
  });

  it("gives each entry absolute language alternates with x-default", () => {
    const entry = sitemap.find((row) => row.url === `${ORIGIN}/ar/products/tulip-carnival`);
    expect(entry?.alternates?.languages).toEqual({
      en: `${ORIGIN}/en/products/tulip-carnival`,
      ar: `${ORIGIN}/ar/products/tulip-carnival`,
      "x-default": `${ORIGIN}/en/products/tulip-carnival`,
    });
    expect(entry?.lastModified).toEqual(DAY);
    expect(entry?.images).toEqual([`${ORIGIN}/images/products/tulip-carnival-1.jpg`]);
  });

  it("leaves out images a product doesn't have, and private or filtered pages", () => {
    expect(sitemap.find((row) => row.url === `${ORIGIN}/en/products/no-photo`)?.images).toBeUndefined();
    expect(urls.some((url) => /\/(cart|checkout|account|admin|login|wishlist|reviews)\b|\?/.test(url))).toBe(false);
  });
});

describe("buildRobots", () => {
  it("closes the private sections in both languages and points to the sitemap", () => {
    const robots = buildRobots(ORIGIN, { preview: false });
    const rules = Array.isArray(robots.rules) ? robots.rules[0] : robots.rules;
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(expect.arrayContaining(["/api/", "/en/admin", "/ar/admin", "/ar/checkout", "/en/account"]));
    // Auth pages stay crawlable, so their noindex is read.
    expect(rules.disallow).not.toContain("/en/login");
    expect(robots.sitemap).toBe(`${ORIGIN}/sitemap.xml`);
  });

  it("closes a preview deployment entirely", () => {
    expect(buildRobots(ORIGIN, { preview: true })).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
