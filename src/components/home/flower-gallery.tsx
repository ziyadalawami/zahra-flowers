import Image, { type StaticImageData } from "next/image";
import { getTranslations } from "next-intl/server";
import chalkboard from "@/assets/images/gallery/chalkboard.jpg";
import marketStall from "@/assets/images/gallery/market-stall.jpg";
import roseBasket from "@/assets/images/gallery/rose-basket.jpg";
import workbench from "@/assets/images/gallery/workbench.jpg";
import wrappedOnLinen from "@/assets/images/gallery/wrapped-on-linen.jpg";
import { SprigMark } from "@/components/brand/botanical-marks";
import { cn } from "@/lib/utils";

type GalleryPhotoId = "wrappedOnLinen" | "roseBasket" | "chalkboard" | "workbench" | "marketStall";

type GalleryPhoto = {
  /** Also the message key: `home.gallery.photos.<id>`. */
  id: GalleryPhotoId;
  image: StaticImageData;
  /** Where the tile sits in the mosaic, on phones and from `lg` up. */
  tile: string;
  /** Which part of the photo stays in view when the tile crops it. */
  focus: string;
  sizes: string;
};

const SMALL = "(min-width: 1024px) 17rem, 50vw";
const WIDE = "(min-width: 1024px) 35rem, 100vw";

/*
 * The mosaic, four columns by two rows from `lg` up:
 *   [ tall ][ small ][ small ][ tall ]
 *   [ tall ][     wide       ][ tall ]
 * On phones, two columns: the first photo tall beside two small ones, then two wide ones.
 */
const PHOTOS: readonly GalleryPhoto[] = [
  { id: "wrappedOnLinen", image: wrappedOnLinen, tile: "row-span-2", focus: "object-[50%_60%]", sizes: SMALL },
  { id: "roseBasket", image: roseBasket, tile: "", focus: "object-[45%_40%]", sizes: SMALL },
  { id: "chalkboard", image: chalkboard, tile: "", focus: "object-[38%_50%]", sizes: SMALL },
  {
    id: "workbench",
    image: workbench,
    tile: "col-span-2 lg:col-start-2 lg:row-start-2",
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
 * The first thing under the hero (design polish 2026-11-19): a small mosaic of real-life photos
 * from around the flower market and the studio, so the page opens with the place before the
 * products. A quiet label rather than a big heading. The photos are real (sources in
 * src/assets/images/CREDITS.md) and show no people (constitution VII). They slowly zoom on hover.
 */
export async function FlowerGallery() {
  const t = await getTranslations("home.gallery");
  return (
    <section
      data-slot="home-gallery"
      aria-labelledby="home-gallery-title"
      className="mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6 sm:pt-20"
    >
      <div className="mb-8 flex items-center justify-center gap-3 sm:mb-10">
        <SprigMark className="w-12 text-leaf" />
        <h2 id="home-gallery-title" className="label-caps text-primary">
          {t("title")}
        </h2>
        <SprigMark className="w-12 -scale-x-100 text-leaf rtl:scale-x-100" />
      </div>
      <ul className="grid auto-rows-[11rem] grid-cols-2 gap-3 sm:auto-rows-[15rem] sm:gap-4 lg:grid-cols-4 lg:grid-rows-[16rem_16rem] lg:gap-5">
        {PHOTOS.map((photo) => (
          <li key={photo.id} className={cn("group relative overflow-hidden rounded-sm bg-muted", photo.tile)}>
            <Image
              src={photo.image}
              alt={t(`photos.${photo.id}`)}
              fill
              sizes={photo.sizes}
              placeholder={"blur"}
              className={cn(
                "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none",
                photo.focus,
              )}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
