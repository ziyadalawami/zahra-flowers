import { useTranslations } from "next-intl";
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
  /**
   * `editorial`: the shop and occasion pages, a line of larger heading type with air between
   * the links and the current one underlined.
   * `quiet`: My account and the admin panel, plain labels with the current one on a rose shape,
   * like every other selected state on the site.
   */
  look?: "editorial" | "quiet";
  /** The list's id; each row on a page needs its own. */
  listId?: string;
};

// Brand round 2026-11-27 (options J and E), editorial line restyled 2026-11-30 ("underline"). In
// both looks the current link differs by shape as well as colour (FR-005): a fine rose line under
// it in the editorial row (hover draws a faint one in from the reading start), a filled shape in
// the quiet one.
const LINK_CLASSES = {
  editorial:
    "relative inline-flex min-h-11 items-center whitespace-nowrap font-display text-[1.15rem] font-light text-muted-foreground transition-colors duration-150 hover:text-foreground sm:text-[1.4rem] aria-[current=page]:text-primary after:inset-x-0 after:absolute after:bottom-1.5 after:h-[1.5px] after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-[scale,opacity] after:duration-200 after:ease-out hover:after:scale-x-100 hover:not-aria-[current=page]:after:opacity-35 aria-[current=page]:after:scale-x-100 rtl:after:origin-right",
  quiet:
    "label-text relative inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-4 text-foreground/75 transition-colors duration-150 hover:bg-secondary hover:text-secondary-foreground aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary aria-[current=page]:hover:text-primary-foreground",
} as const;

/**
 * The category choices above a product grid (specs/004-product-catalog FR-005, FR-006), also the
 * occasion pages, My account and the admin panel: "all" first when given, then the entries in
 * their fixed order. Each is a real link with its own address. The row stays on one line; when
 * it is wider than its box it scrolls inside itself, with ‹ › arrows that move one link per click
 * (`CategoryTabsScroll`), so the page itself never scrolls sideways (FR-008). Choosing a link
 * keeps the scroll position (`scroll={false}`), so the row stays put and only the content changes.
 */
export function CategoryNav({
  label,
  allLabel,
  categories,
  basePath = "/shop",
  currentSlug,
  preserveQuery = "",
  look = "editorial",
  listId = "category-tabs",
}: CategoryNavProps) {
  const t = useTranslations("common");
  const linkClasses = LINK_CLASSES[look];
  return (
    <nav aria-label={label} className="relative flex items-center">
      <ul id={listId} data-look={look} className={cn("category-tabs flex min-w-0 flex-1", look === "quiet" ? "gap-1" : "gap-x-6 sm:gap-x-7")}>
        {allLabel ? (
          <li>
            <Link
              href={`${basePath}${preserveQuery}`}
              // Keep the reader where they are, like the sort and filters: only the results change.
              scroll={false}
              aria-current={currentSlug === null ? "page" : undefined}
              className={linkClasses}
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
              // Keep the reader where they are, like the sort and filters: only the results change.
              scroll={false}
              aria-current={currentSlug === category.slug ? "page" : undefined}
              className={linkClasses}
            >
              {category.name}
              <PendingLinkIndicator />
            </Link>
          </li>
        ))}
      </ul>
      <CategoryTabsScroll listId={listId} previousLabel={t("showPrevious")} nextLabel={t("showMore")} />
    </nav>
  );
}
