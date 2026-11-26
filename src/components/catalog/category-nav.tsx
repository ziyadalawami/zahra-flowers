import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { CategoryTabsScroll } from "@/components/catalog/category-tabs-scroll";
import { Link } from "@/i18n/navigation";
import type { CategoryView } from "@/lib/catalog/localize";
import { cn } from "@/lib/utils";

type CategoryNavProps = {
  /** Translated name of the navigation landmark. */
  label: string;
  /** Translated text of the "all products" choice; without it the row has no "all" tab. */
  allLabel?: string;
  /** The tabs' entries: the shop's categories, or the occasions. */
  categories: readonly Pick<CategoryView, "slug" | "name">[];
  /** Where the tabs lead: `{basePath}` for "all", `{basePath}/{slug}` for each entry. */
  basePath?: string;
  /** `null` when all products are showing. */
  currentSlug: string | null;
  /**
   * The current query string (`?occasion=…`, or empty), added to every link so switching
   * category keeps the search and the other filters (specs/005-shop-discovery research R9).
   */
  preserveQuery?: string;
  /** Tighter gaps, so a longer row (the admin panel's nine sections) fits a desktop screen. */
  compact?: boolean;
};

// Text tabs on a hairline (redesign 2026-11-25). The current one is underlined as well as rose,
// so it differs by shape and not by colour alone (FR-005); hover draws the same underline in.
const LINK_CLASSES =
  "label-caps relative inline-flex min-h-12 shrink-0 text-[0.8125rem] [&:lang(ar)]:text-base items-center whitespace-nowrap text-foreground/75 transition-colors duration-150 hover:text-primary aria-[current=page]:text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-200 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100 rtl:after:origin-right";

/**
 * The category choices above the product grid (specs/004-product-catalog FR-005, FR-006):
 * "all" first, then the categories in their fixed order. The occasion pages use the same row for
 * the eight occasions, without "all" (redesign 2026-11-25). Each is a real link with its own
 * address. The row stays on one line: when it is wider than the screen it scrolls on its own,
 * fading out at the edge that has more tabs (`category-tabs` in globals.css), so the page itself
 * never scrolls sideways (FR-008).
 */
export function CategoryNav({
  label,
  allLabel,
  categories,
  basePath = "/shop",
  currentSlug,
  preserveQuery = "",
  compact = false,
}: CategoryNavProps) {
  return (
    <nav aria-label={label} className="border-b border-border">
      <ul
        id="category-tabs"
        className={cn("category-tabs flex", compact ? "gap-x-6 sm:gap-x-7" : "gap-x-7 sm:gap-x-9")}
      >
        {allLabel ? (
          <li>
            <Link
              href={`${basePath}${preserveQuery}`}
              aria-current={currentSlug === null ? "page" : undefined}
              className={LINK_CLASSES}
            >
              {allLabel}
              <PendingLinkIndicator />
            </Link>
          </li>
        ) : null}
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={`${basePath}/${category.slug}${preserveQuery}`}
              aria-current={currentSlug === category.slug ? "page" : undefined}
              className={LINK_CLASSES}
            >
              {category.name}
              <PendingLinkIndicator />
            </Link>
          </li>
        ))}
      </ul>
      <CategoryTabsScroll listId="category-tabs" />
    </nav>
  );
}
