import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { ReviewProductView } from "@/lib/catalog/localize";

/** Products from delivered orders that have no review yet (specs/017-product-reviews FR-025). */
export async function ReadyToReviewList({ products }: { products: readonly ReviewProductView[] }) {
  const t = await getTranslations("reviews.mine");
  if (products.length === 0) {
    return <p className="text-muted-foreground">{t("readyEmpty")}</p>;
  }
  return (
    <ul data-slot="ready-to-review-list" className="grid gap-4 sm:grid-cols-2">
      {products.map((product) => (
        <li key={product.id} className="flex items-center gap-4 rounded-sm border border-border bg-card p-3">
          {product.image ? (
            <Image
              src={product.image.path}
              alt={product.image.alt}
              width={64}
              height={80}
              className="h-20 w-16 shrink-0 rounded-sm object-cover"
            />
          ) : null}
          <div className="flex min-w-0 flex-col gap-2">
            <span className="font-medium text-foreground">{product.name}</span>
            <Link
              href={`/reviews/${product.slug}`}
              aria-label={t("readyWriteFor", { product: product.name })}
              className="relative w-fit text-primary underline underline-offset-4 hover:text-foreground"
            >
              {t("readyWrite")}
              <PendingLinkIndicator />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
