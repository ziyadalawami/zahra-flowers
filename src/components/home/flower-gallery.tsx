import Image, { type StaticImageData } from "next/image";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import chalkboard from "@/assets/images/gallery/chalkboard.jpg";
import marketStall from "@/assets/images/gallery/market-stall.jpg";
import roseBasket from "@/assets/images/gallery/rose-basket.jpg";
import workbench from "@/assets/images/gallery/workbench.jpg";
import wrappedOnLinen from "@/assets/images/gallery/wrapped-on-linen.jpg";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

type GalleryPhotoId =
  "wrappedOnLinen" | "roseBasket" | "chalkboard" | "workbench" | "marketStall";

type GalleryPhoto = {
  /** Also the message key: `home.gallery.photos.<id>`. */
  id: GalleryPhotoId;
  image: StaticImageData;
  /** Where the tile sits in the mosaic, on phones and from `lg` up, and its shape. */
  tile: string;
  /** Which part of the photo stays in view when the tile crops it. */
  focus: string;
  sizes: string;
};

// Every tile crops its photo (object-cover), the tall ones deeply, so each asks for a source
// wider than the tile itself to stay sharp once cropped. Below 1024px the wide tiles are wider in
// shape than their photos (about 2:1 against 3:2), so the photo fits the tile's width and only its
// top and bottom are cropped: the screen's width is enough (150vw fetched 1920 px photos on
// phones, mobile-perf 2026-11-30). The small tiles are half the width of a phone's screen and
// cover-crop a 3:2 (or tall 2:3) photo to their height, which needs about two-thirds of the
// screen's width (SEO and performance round 2026-12-02).
const SMALL = "(min-width: 1024px) 34rem, 65vw";
const WIDE = "(min-width: 1024px) 50rem, 100vw";

/*
 * The mosaic, four columns by two rows from `lg` up:
 *   [ tall ][ small ][ small ][ tall ]
 *   [ tall ][     wide       ][ tall ]
 * Below `lg`, two columns: one wide photo on top, the tall one beside two small ones, and the
 * other wide photo at the foot.
 */
const PHOTOS: readonly GalleryPhoto[] = [
  {
    id: "wrappedOnLinen",
    image: wrappedOnLinen,
    tile: "row-span-2",
    focus: "object-[50%_60%]",
    sizes: SMALL,
  },
  {
    id: "roseBasket",
    image: roseBasket,
    tile: "",
    focus: "object-[45%_40%]",
    sizes: SMALL,
  },
  {
    id: "chalkboard",
    image: chalkboard,
    tile: "",
    focus: "object-[38%_50%]",
    sizes: SMALL,
  },
  {
    id: "workbench",
    image: workbench,
    tile: "order-first col-span-2 lg:order-none lg:col-start-2 lg:row-start-2",
    focus: "object-center",
    sizes: WIDE,
  },
  {
    id: "marketStall",
    image: marketStall,
    tile: "col-span-2 lg:col-span-1 lg:col-start-4 lg:row-span-2 lg:row-start-1",
    focus: "object-[30%_50%]",
    sizes: WIDE,
  },
];

/**
 * The first thing under the hero (design polish 2026-11-19; redesign 2026-11-25): a heading and
 * a mosaic of real-life photos from around the flower market and the studio, so the page opens
 * with the place before the products. Every photo has the same soft corners as the hero frame,
 * and the heading and its line of text share one row, so the mosaic sits close under them. The photos are real (sources in src/assets/images/CREDITS.md) and
 * show no people (constitution VII). Each one drifts a little closer on hover.
 */
export async function FlowerGallery() {
  const t = await getTranslations("home.gallery");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "home.gallery" });
  return (
    <section
      data-slot="home-gallery"
      aria-labelledby="home-gallery-title"
      className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-28"
    >
      <SectionHeading
        id="home-gallery-title"
        twin={{ text: tTwin("twin"), locale: twinLocale }}
        title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
        action={
          <p className="max-w-sm text-lg leading-relaxed text-muted-foreground sm:text-end">
            {t("body")}
          </p>
        }
      />
      <ul className="mt-12 grid auto-rows-[11rem] grid-cols-2 gap-3 sm:mt-16 sm:auto-rows-[15rem] sm:gap-4 lg:grid-cols-4 lg:grid-rows-[16rem_16rem] lg:gap-4">
        {PHOTOS.map((photo) => (
          <li
            key={photo.id}
            className={cn(
              "group relative isolate overflow-hidden rounded-md bg-muted",
              photo.tile,
            )}
          >
            <Image
              src={photo.image}
              alt={t(`photos.${photo.id}`)}
              fill
              sizes={photo.sizes}
              placeholder={"blur"}
              className={cn(
                // Stays on its own layer where a mouse can hover, so the photo doesn't nudge sideways
                // as the zoom-out finishes (the same fix is on every hover-zoom photo).
                "object-cover transition-transform duration-700 ease-(--ease-photo) group-hover:scale-[1.03] motion-reduce:duration-0 pointer-fine:will-change-transform",
                photo.focus,
              )}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
