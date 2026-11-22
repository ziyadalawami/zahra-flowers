import { minorToMajor, minorUnitDigits } from "@/lib/money";
import type { RatingSummaryView } from "./review-rules";

/**
 * schema.org data for a product page (specs/017-product-reviews FR-032a, research R13). Built
 * from the same views the page renders, so it can never disagree with the visible content.
 * Rating data is included only when the product has published reviews.
 */

export type JsonLdReview = {
  rating: number;
  body: string;
  displayName: string;
  /** ISO date-time. */
  publishedAt: string;
};

export type ProductJsonLdInput = {
  name: string;
  slug: string;
  description: string;
  priceMinor: number;
  inStock: boolean;
  /** Absolute URL of the product page. */
  url: string;
  /** Absolute image URLs. */
  imageUrls: string[];
  currency: string;
  summary: RatingSummaryView | null;
  reviews: readonly JsonLdReview[];
};

export function buildProductJsonLd(input: ProductJsonLdInput): Record<string, unknown> {
  const price = minorToMajor(input.priceMinor, input.currency).toFixed(minorUnitDigits(input.currency));
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: input.name,
    sku: input.slug,
    url: input.url,
    image: input.imageUrls,
    description: input.description,
    offers: {
      "@type": "Offer",
      url: input.url,
      price,
      priceCurrency: input.currency,
      availability: input.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  if (input.summary) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: input.summary.average,
      reviewCount: input.summary.count,
      bestRating: 5,
      worstRating: 1,
    };
    data.review = input.reviews.map((review) => ({
      "@type": "Review",
      reviewRating: { "@type": "Rating", ratingValue: review.rating, bestRating: 5, worstRating: 1 },
      reviewBody: review.body,
      author: { "@type": "Person", name: review.displayName },
      datePublished: review.publishedAt.slice(0, 10),
    }));
  }
  return data;
}

/** JSON for a `<script type="application/ld+json">`, with `<` escaped so text can't close the tag. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
