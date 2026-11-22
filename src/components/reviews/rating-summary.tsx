import { useFormatter, useTranslations } from "next-intl";
import type { RatingSummaryView } from "@/lib/reviews/review-rules";
import { cn } from "@/lib/utils";
import { StarRating } from "./star-rating";

type RatingSummaryProps = {
  rating: RatingSummaryView | null;
  variant: "card" | "page";
  /** Page variant: the element the summary links to (the reviews section). */
  href?: string;
  className?: string;
};

/**
 * The published rating of a product (specs/017-product-reviews FR-019, FR-020,
 * contracts/ui-reviews.md): stars, the average to one decimal and the count. Renders nothing
 * without published reviews: no empty stars, no "0 reviews". The visible parts are hidden from
 * assistive technology, which reads one sentence instead ("Rated 4.3 out of 5, 3 reviews").
 */
export function RatingSummary({ rating, variant, href = "#reviews", className }: RatingSummaryProps) {
  const t = useTranslations("reviews.summary");
  const format = useFormatter();
  if (!rating) return null;

  const average = format.number(rating.average, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    numberingSystem: "latn",
  });
  const count = format.number(rating.count, { numberingSystem: "latn" });
  const label = t("label", { average, count: rating.count });

  const content = (
    <>
      <StarRating stars={rating.stars} average={rating.average} size={variant === "card" ? "sm" : "md"} decorative />
      <span aria-hidden="true" className="tabular-nums">
        {variant === "card" ? t("cardText", { average, count }) : t("pageText", { average, count: rating.count })}
      </span>
      <span className="sr-only">{label}</span>
    </>
  );

  if (variant === "card") {
    return (
      <span
        data-slot="rating-summary"
        className={cn("inline-flex items-center gap-1.5 text-sm text-muted-foreground", className)}
      >
        {content}
      </span>
    );
  }
  return (
    <a
      href={href}
      data-slot="rating-summary"
      className={cn(
        "inline-flex min-h-11 w-fit items-center gap-2 rounded-sm text-foreground underline-offset-4 transition-colors duration-150 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      {content}
    </a>
  );
}
