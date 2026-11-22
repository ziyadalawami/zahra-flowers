import { CircleCheckIcon, CircleXIcon, ClockIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { reviewStatusKey, type ReviewStatusValue } from "@/lib/reviews/review-status";
import { cn } from "@/lib/utils";

// specs/017-product-reviews contracts/ui-reviews.md "ReviewStatusBadge": an icon and a word,
// never colour alone (the same look as the order status badge).
const STATUS: Record<ReviewStatusValue, { Icon: LucideIcon; className: string }> = {
  PENDING: { Icon: ClockIcon, className: "border-warning/40 text-foreground" },
  PUBLISHED: { Icon: CircleCheckIcon, className: "border-success/40 text-success" },
  REJECTED: { Icon: CircleXIcon, className: "border-destructive/50 text-destructive" },
};

export function ReviewStatusBadge({ status, className }: { status: ReviewStatusValue; className?: string }) {
  const t = useTranslations("reviews.status");
  const { Icon, className: tone } = STATUS[status];
  return (
    <span
      data-slot="review-status"
      data-status={status}
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-sm border bg-card px-2.5 py-1 text-sm font-medium",
        tone,
        className,
      )}
    >
      <Icon strokeWidth={1.25} className="size-4" aria-hidden="true" />
      {t(reviewStatusKey(status))}
    </span>
  );
}
