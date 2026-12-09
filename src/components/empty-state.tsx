import type { ComponentType } from "react";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

type EmptyStateProps = {
  /** `data-slot` of the block, which tests and styles look for (for example `cart-empty`). */
  slot: string;
  /** A thin line icon (Lucide or `CartIcon`); its lines draw themselves in. */
  icon: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: true }>;
  title: string;
  body: string;
  /** The way on, a link to the shop. */
  actionLabel: string;
  actionHref: string;
};

/**
 * A page with nothing to show yet: the empty cart, wishlist, orders and checkout (cleanup
 * 2026-12-09, which brought the four copies back together). An icon, a heading, a line and a
 * button, rising in one after another as the icon draws (`empty-enter` in globals.css,
 * design-motion 2026-11-29). The button leads to a dynamic page, so it shows the loading bar.
 */
export function EmptyState({ slot, icon: Icon, title, body, actionLabel, actionHref }: EmptyStateProps) {
  return (
    <div data-slot={slot} className="empty-enter mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center">
      <Icon aria-hidden={true} strokeWidth={1.25} className="size-10 text-primary" />
      <h2 className="font-display text-2xl text-foreground">{title}</h2>
      <p className="text-muted-foreground">{body}</p>
      <Button asChild>
        <Link href={actionHref} className="relative">
          {actionLabel}
          <PendingLinkIndicator />
        </Link>
      </Button>
    </div>
  );
}
