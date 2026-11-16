import { ProductCard } from "@/components/catalog/product-card";
import type { ProductCardView } from "@/lib/catalog/localize";

type ProductGridProps = {
  products: readonly ProductCardView[];
};

/** How many cards load their photo right away: the first row on a phone. */
const EAGER_CARDS = 2;

/** Product cards in a grid: 2 columns on phones, 3 from `sm`, 4 from `lg`. */
export function ProductGrid({ products }: ProductGridProps) {
  return (
    <ul
      data-slot="product-grid"
      className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-4"
    >
      {products.map((product, index) => (
        <li key={product.slug} className="min-w-0">
          <ProductCard product={product} eager={index < EAGER_CARDS} />
        </li>
      ))}
    </ul>
  );
}
