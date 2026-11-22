import { describe, expect, it } from "vitest";
import { buildProductJsonLd, serializeJsonLd, type ProductJsonLdInput } from "@/lib/reviews/review-json-ld";
import { ratingSummary } from "@/lib/reviews/review-rules";

const BASE: ProductJsonLdInput = {
  name: "Blush Rose Posy",
  slug: "blush-rose-posy",
  description: "Soft pink roses.",
  priceMinor: 4550,
  inStock: true,
  url: "https://example.test/en/products/blush-rose-posy",
  imageUrls: ["https://example.test/images/products/blush-rose-posy-1.jpg"],
  currency: "USD",
  summary: null,
  reviews: [],
};

describe("buildProductJsonLd (specs/017-product-reviews FR-032a, research R13)", () => {
  it("has no rating data without published reviews", () => {
    const data = buildProductJsonLd(BASE);
    expect(data.aggregateRating).toBeUndefined();
    expect(data.review).toBeUndefined();
    expect(data.offers).toMatchObject({ price: "45.50", priceCurrency: "USD", availability: "https://schema.org/InStock" });
  });

  it("matches the summary and the reviews shown", () => {
    const data = buildProductJsonLd({
      ...BASE,
      inStock: false,
      summary: ratingSummary(13, 3),
      reviews: [{ rating: 5, body: "Lovely", displayName: "Layla H.", publishedAt: "2026-11-20T10:00:00.000Z" }],
    });
    expect(data.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.3,
      reviewCount: 3,
      bestRating: 5,
      worstRating: 1,
    });
    expect(data.review).toEqual([
      {
        "@type": "Review",
        reviewRating: { "@type": "Rating", ratingValue: 5, bestRating: 5, worstRating: 1 },
        reviewBody: "Lovely",
        author: { "@type": "Person", name: "Layla H." },
        datePublished: "2026-11-20",
      },
    ]);
    expect(data.offers).toMatchObject({ availability: "https://schema.org/OutOfStock" });
  });

  it("formats zero-decimal currencies without decimals", () => {
    expect(buildProductJsonLd({ ...BASE, priceMinor: 4500, currency: "JPY" }).offers).toMatchObject({ price: "4500" });
  });
});

describe("serializeJsonLd", () => {
  it("escapes < so review text can't close the script tag", () => {
    const json = serializeJsonLd({ body: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual({ body: "</script><script>alert(1)</script>" });
  });
});
