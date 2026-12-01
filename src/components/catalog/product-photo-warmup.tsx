"use client";

import { getImageProps } from "next/image";
import { useEffect } from "react";
import { preload } from "react-dom";
import { PRODUCT_PHOTO_SIZES } from "@/lib/catalog/product-morph";
import { rememberPressedPhoto } from "@/lib/catalog/pressed-photo";

/** The card photo inside a pressed product card link, with the card's slug. */
function pressedCard(target: EventTarget | null): { slug: string; photo: HTMLImageElement } | null {
  if (!(target instanceof Element)) return null;
  const link = target.closest('[data-slot="product-card-link"]');
  const slug = link?.closest<HTMLElement>('[data-slot="product-card"]')?.dataset.productSlug;
  const photo = link?.querySelector<HTMLImageElement>('[data-slot="product-card-main-photo"]');
  return slug && photo?.currentSrc ? { slug, photo } : null;
}

/**
 * Warms the product photo up the moment a product card is pressed (mobile-perf 2026-11-30,
 * `pressed-photo.ts`): it remembers the card's photo for the gallery to show underneath, and
 * starts loading the product page's larger first photo with the gallery's own sizes, so the photo
 * morph lands on a photo instead of an empty frame. A finger or mouse press comes before the
 * click; Enter on a focused card counts too. One listener for every card on the page.
 */
export function ProductPhotoWarmup() {
  useEffect(() => {
    function warm(target: EventTarget | null) {
      const card = pressedCard(target);
      if (!card) return;
      rememberPressedPhoto(card.slug, card.photo.currentSrc);
      // An optimized photo's address carries the original in `url`; otherwise it is the original.
      const address = new URL(card.photo.currentSrc, window.location.href);
      const src = address.searchParams.get("url") ?? address.pathname;
      const { props } = getImageProps({ src, alt: "", fill: true, sizes: PRODUCT_PHOTO_SIZES });
      preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority: "high" });
    }
    function onPointerDown(event: PointerEvent) {
      warm(event.target);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Enter") warm(event.target);
    }
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, []);
  return null;
}
