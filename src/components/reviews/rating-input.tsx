import { StarIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { MAX_RATING } from "@/lib/reviews/review-rules";
import { cn } from "@/lib/utils";

type RatingInputProps = {
  defaultValue: number | null;
  error: string | null;
  id?: string;
};

/**
 * The 1–5 star choice (specs/017-product-reviews FR-004, contracts/ui-reviews.md "RatingInput"):
 * a fieldset of five native radios, so it works with the keyboard and without JavaScript. Each
 * star is a 44 px label with a screen-reader name ("3 stars"); the fill follows the checked radio
 * through CSS in globals.css.
 */
export function RatingInput({ defaultValue, error, id = "review-rating" }: RatingInputProps) {
  const t = useTranslations("reviews");
  const errorId = `${id}-error`;
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      data-slot="rating-input"
      aria-describedby={error ? errorId : undefined}
      className="flex flex-col gap-2"
    >
      <legend className="mb-2 text-sm font-medium text-foreground">{t("form.ratingLegend")}</legend>
      <div className="flex w-fit">
        {Array.from({ length: MAX_RATING }, (_, index) => index + 1).map((value) => (
          <label
            key={value}
            className="flex size-11 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors duration-150 hover:text-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <input
              type="radio"
              name="rating"
              value={value}
              defaultChecked={defaultValue === value}
              className="sr-only"
            />
            <StarIcon data-slot="rating-star" aria-hidden="true" strokeWidth={1.25} className="size-8" />
            <span className="sr-only">{t("stars.option", { count: value })}</span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={errorId} className={cn("text-sm text-destructive")}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
