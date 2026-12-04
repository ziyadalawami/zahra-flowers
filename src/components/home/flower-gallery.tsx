import Image, { type StaticImageData } from "next/image";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import bicycle from "@/assets/images/gallery/bicycle.jpg";
import gardenBench from "@/assets/images/gallery/garden-bench.jpg";
import kitchen from "@/assets/images/gallery/kitchen.jpg";
import picnic from "@/assets/images/gallery/picnic.jpg";
import windowSeat from "@/assets/images/gallery/window-seat.jpg";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

type GalleryPhotoId = "bicycle" | "gardenBench" | "kitchen" | "windowSeat" | "picnic";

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
    id: "bicycle",
    image: bicycle,
    tile: "row-span-2",
    focus: "object-[85%_62%]",
    sizes: SMALL,
  },
  {
    id: "gardenBench",
    image: gardenBench,
    tile: "",
    focus: "object-[50%_45%]",
    sizes: SMALL,
  },
  {
    id: "kitchen",
    image: kitchen,
    tile: "",
    focus: "object-[45%_60%]",
    sizes: SMALL,
  },
  {
    id: "windowSeat",
    image: windowSeat,
    tile: "order-first col-span-2 lg:order-none lg:col-start-2 lg:row-start-2",
    focus: "object-[55%_45%]",
    sizes: WIDE,
  },
  {
    id: "picnic",
    image: picnic,
    tile: "col-span-2 lg:col-span-1 lg:col-start-4 lg:row-span-2 lg:row-start-1",
    focus: "object-[35%_55%]",
    sizes: WIDE,
  },
];

/**
 * The first thing under the hero (design polish 2026-11-19; redesign 2026-11-25; new photos
 * 2026-12-02, golden light 2026-12-04): a heading and a mosaic of warm everyday scenes with flowers, on colourful streets
 * and at home, so the page opens with the moments the flowers are for before the products. Every
 * photo has soft corners, and the heading and its line of text share one row, so the mosaic sits
 * close under them. Sources are in src/assets/images/CREDITS.md; the photos show no people
 * (constitution VII). Each one drifts a little closer on hover.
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
            className={cn("group relative isolate overflow-hidden rounded-md bg-muted", photo.tile)}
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
