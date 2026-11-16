"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ImageView } from "@/lib/catalog/localize";
import { cn } from "@/lib/utils";

type ProductGalleryProps = {
  images: readonly ImageView[];
};

/**
 * Product photos (specs/004-product-catalog research R12, FR-017): one large photo and a row of
 * thumbnail buttons that work with touch, mouse and keyboard. The first photo is in the server
 * HTML, so it shows before this component hydrates. Photos only: zoom, video and 360° views
 * belong to later features.
 */
export function ProductGallery({ images }: ProductGalleryProps) {
  const t = useTranslations("product.gallery");
  const [selected, setSelected] = useState(0);
  // Announce only after the visitor picks a photo, not on first render.
  const [announce, setAnnounce] = useState(false);
  const total = images.length;
  const current = images[Math.min(selected, total - 1)];

  if (!current) {
    return null;
  }

  return (
    <div role="group" aria-label={t("label")} data-slot="product-gallery" className="flex flex-col gap-3">
      <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-muted">
        <Image
          key={current.path}
          src={current.path}
          alt={current.alt}
          data-slot="product-gallery-photo"
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          loading="eager"
          fetchPriority="high"
          className="object-cover"
        />
      </div>
      {total > 1 ? (
        <ul className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <li key={image.path}>
              <button
                type="button"
                aria-label={t("showPhoto", { number: String(index + 1), total: String(total) })}
                aria-current={index === selected ? "true" : undefined}
                onClick={() => {
                  setSelected(index);
                  setAnnounce(true);
                }}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-sm border-2 border-transparent bg-muted opacity-70 transition-[opacity,border-color] duration-150 hover:opacity-100 sm:size-20",
                  "aria-[current=true]:border-primary aria-[current=true]:opacity-100",
                )}
              >
                <Image src={image.path} alt={""} fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p role="status" className="sr-only">
        {announce ? t("position", { current: String(selected + 1), total: String(total) }) : null}
      </p>
    </div>
  );
}
