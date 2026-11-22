import { StarIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const SIZES = {
  // Five stars side by side, no gap: the filled layer's inner row must match the outline row.
  sm: { star: "size-4", row: "w-20" },
  md: { star: "size-5", row: "w-25" },
} as const;

type StarRatingProps = {
  /** The stars to fill, 0–5 in half steps. */
  stars: number;
  /** The value read out to assistive technology ("Rated 4.3 out of 5"). */
  average: number;
  size?: keyof typeof SIZES;
  /** Hide from assistive technology when the surrounding text already says the rating. */
  decorative?: boolean;
  className?: string;
};

function StarRow({ className, filled }: { className: string; filled: boolean }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((index) => (
        <StarIcon
          key={index}
          aria-hidden="true"
          strokeWidth={1.25}
          className={cn("shrink-0", className, filled ? "fill-current text-primary" : "text-muted-foreground")}
        />
      ))}
    </>
  );
}

/**
 * Five stars with a filled layer clipped to `stars × 20%` from the inline start, so they fill
 * from the right in Arabic (specs/017-product-reviews research R9, FR-022). Announced as text,
 * never as a row of images.
 */
export function StarRating({ stars, average, size = "md", decorative = false, className }: StarRatingProps) {
  const t = useTranslations("reviews.stars");
  const format = useFormatter();
  const { star, row } = SIZES[size];
  const percent = Math.max(0, Math.min(100, stars * 20));
  const label = t("label", {
    average: format.number(average, { minimumFractionDigits: 1, maximumFractionDigits: 1, numberingSystem: "latn" }),
  });
  return (
    <span
      data-slot="star-rating"
      data-stars={stars}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      className={cn("relative inline-flex shrink-0", row, className)}
    >
      <StarRow className={star} filled={false} />
      <span className="absolute inset-y-0 start-0 overflow-hidden" style={{ width: `${percent}%` }}>
        <span className={cn("flex", row)}>
          <StarRow className={star} filled />
        </span>
      </span>
    </span>
  );
}
