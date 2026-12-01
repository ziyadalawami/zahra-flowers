"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { PRODUCT_MORPH_SHARE, PRODUCT_PHOTO_SIZES, productMorphName } from "@/lib/catalog/product-morph";
import { pressedPhotoFor } from "@/lib/catalog/pressed-photo";
import {
  ViewTransition,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { ImageView } from "@/lib/catalog/localize";
import { cn } from "@/lib/utils";

type ProductGalleryProps = {
  images: readonly ImageView[];
  /** Names the first photo, so a card's photo morphs into it (`product-morph.ts`). */
  productSlug: string;
};

const subscribeNothing = () => () => {};

const PHOTO_BOX = "relative aspect-[4/5] overflow-hidden rounded-md bg-muted";
const PHOTO_SIZES = PRODUCT_PHOTO_SIZES;
const NAV_BUTTON =
  "press-icon absolute top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-card/80 backdrop-blur-sm text-foreground shadow-sm transition-[opacity,color] duration-150 hover:text-primary disabled:pointer-events-none disabled:opacity-0";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Product photos (specs/010-product-extras US3, FR-015 to FR-019, research R4/R5). The large
 * photo area is a native scroll-snap strip: swiping, stopping at both ends, vertical page
 * scrolling, the arrow keys (once focused) and the Arabic (RTL) order all come from the browser.
 * Thumbnails are links to `#photo-n`, so they work before JavaScript. After hydration an
 * IntersectionObserver tracks the current photo, thumbnails scroll only the strip, previous/next
 * buttons appear, and changes made by the visitor are announced. Photos only: zoom, video and
 * 360° views are out of scope.
 */
/** The first photo's box, named for the morph from the product's card. */
function MorphTarget({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <ViewTransition name={productMorphName(slug)} share={PRODUCT_MORPH_SHARE} default="none">
      {children}
    </ViewTransition>
  );
}

export function ProductGallery({ images, productSlug }: ProductGalleryProps) {
  const t = useTranslations("product.gallery");
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const stripRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  // Announce only after the visitor changes the photo, not on first render.
  const [announce, setAnnounce] = useState(false);
  const total = images.length;
  // Opened from a card: the card's photo, already loaded, sits under the first photo until the
  // larger one arrives, so the morph never lands on an empty frame (pressed-photo.ts). Same 4:5
  // box and centred cover as the card, so the two line up exactly.
  const underneath = pressedPhotoFor(productSlug);
  const firstPhotoStyle = underneath
    ? { backgroundImage: `url("${underneath}")`, backgroundSize: "cover", backgroundPosition: "center" }
    : undefined;

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || total < 2) return;
    const slides = [...strip.querySelectorAll<HTMLElement>("[data-slide-index]")];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.slideIndex);
          setSelected((current) => {
            if (current !== index) setAnnounce(true);
            return index;
          });
        }
      },
      { root: strip, threshold: 0.6 },
    );
    for (const slide of slides) observer.observe(slide);
    return () => observer.disconnect();
  }, [total]);

  /** Scrolls the strip (never the page) so photo `index` fills it, in either direction. */
  function scrollToPhoto(index: number) {
    const strip = stripRef.current;
    const slide = strip?.querySelector<HTMLElement>(`[data-slide-index="${index}"]`);
    if (!strip || !slide) return;
    const offset = slide.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollTo({ left: strip.scrollLeft + offset, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }

  function handleThumbnailClick(event: MouseEvent<HTMLAnchorElement>, index: number) {
    // Without JavaScript the link jumps to the slide; here only the strip moves.
    event.preventDefault();
    scrollToPhoto(index);
  }

  if (total === 0) {
    return null;
  }

  if (total === 1) {
    const [only] = images;
    return (
      <div role="group" aria-label={t("label")} data-slot="product-gallery" className="flex flex-col gap-3">
        <MorphTarget slug={productSlug}>
          <figure id="photo-1" className={PHOTO_BOX} style={firstPhotoStyle}>
            <Image
              src={only.path}
              alt={only.alt}
              data-slot="product-gallery-photo"
              fill
              sizes={PHOTO_SIZES}
              loading="eager"
              fetchPriority="high"
              className="object-cover"
            />
          </figure>
        </MorphTarget>
      </div>
    );
  }

  return (
    <div role="group" aria-label={t("label")} data-slot="product-gallery" className="flex flex-col gap-3">
      <div className="relative">
        <div
          ref={stripRef}
          role="region"
          aria-label={t("strip")}
          tabIndex={0}
          data-slot="product-gallery-strip"
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-md [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden"
        >
          {images.map((image, index) => {
            const photo = (
              <div className={PHOTO_BOX} style={index === 0 ? firstPhotoStyle : undefined}>
                <Image
                  src={image.path}
                  alt={image.alt}
                  data-slot="product-gallery-photo"
                  fill
                  sizes={PHOTO_SIZES}
                  {...(index === 0 ? { loading: "eager", fetchPriority: "high" } : {})}
                  className="object-cover"
                />
              </div>
            );
            return (
              <figure
                key={image.path}
                id={`photo-${index + 1}`}
                data-slide-index={index}
                data-current={index === selected ? "true" : undefined}
                className="w-full shrink-0 snap-center"
              >
                {index === 0 ? <MorphTarget slug={productSlug}>{photo}</MorphTarget> : photo}
              </figure>
            );
          })}
        </div>
        {hydrated ? (
          <>
            <button
              type="button"
              aria-label={t("previous")}
              disabled={selected === 0}
              onClick={() => scrollToPhoto(selected - 1)}
              data-slot="product-gallery-previous"
              className={cn(NAV_BUTTON, "start-2")}
            >
              <ChevronLeft aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
            </button>
            <button
              type="button"
              aria-label={t("next")}
              disabled={selected === total - 1}
              onClick={() => scrollToPhoto(selected + 1)}
              data-slot="product-gallery-next"
              className={cn(NAV_BUTTON, "end-2")}
            >
              <ChevronRight aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
            </button>
          </>
        ) : null}
      </div>
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {images.map((image, index) => (
          <li key={image.path} className="shrink-0">
            <a
              href={`#photo-${index + 1}`}
              aria-label={t("showPhoto", { number: String(index + 1), total: String(total) })}
              aria-current={index === selected ? "true" : undefined}
              onClick={hydrated ? (event) => handleThumbnailClick(event, index) : undefined}
              data-slot="product-gallery-thumbnail"
              className={cn(
                "relative block size-16 overflow-hidden rounded-sm border-2 border-transparent bg-muted opacity-70 transition-[opacity,border-color] duration-150 hover:opacity-100 sm:size-20",
                "aria-[current=true]:border-primary aria-[current=true]:opacity-100",
              )}
            >
              <Image src={image.path} alt={""} fill sizes="80px" className="object-cover" />
            </a>
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {announce ? t("position", { current: String(selected + 1), total: String(total) }) : null}
      </p>
    </div>
  );
}
