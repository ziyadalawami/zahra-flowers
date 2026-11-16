import { Link } from "@/i18n/navigation";
import type { CategoryView } from "@/lib/catalog/localize";

type CategoryNavProps = {
  /** Translated name of the navigation landmark. */
  label: string;
  /** Translated text of the "all products" choice. */
  allLabel: string;
  categories: readonly CategoryView[];
  /** `null` when all products are showing. */
  currentSlug: string | null;
};

// Filled when current, so the current choice differs by shape and not by color alone (FR-005).
const LINK_CLASSES =
  "label-caps inline-flex min-h-11 items-center rounded-sm border border-border px-4 text-foreground transition-colors duration-150 hover:border-primary hover:text-primary aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

/**
 * The category choices above the product grid (specs/004-product-catalog FR-005, FR-006):
 * "all" first, then the categories in their fixed order. Each is a real link with its own
 * address, and the row wraps instead of scrolling sideways (FR-008).
 */
export function CategoryNav({ label, allLabel, categories, currentSlug }: CategoryNavProps) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap justify-center gap-2">
        <li>
          <Link
            href="/shop"
            aria-current={currentSlug === null ? "page" : undefined}
            className={LINK_CLASSES}
          >
            {allLabel}
          </Link>
        </li>
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={`/shop/${category.slug}`}
              aria-current={currentSlug === category.slug ? "page" : undefined}
              className={LINK_CLASSES}
            >
              {category.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
