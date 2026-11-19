import type { StaticImageData } from "next/image";
import flowerShop from "@/assets/images/hero/flower-shop.jpg";
import studioMorning from "@/assets/images/hero/studio-morning.jpg";
import wrappedBouquet from "@/assets/images/hero/wrapped-bouquet.jpg";

export type HeroSlideId = "studioMorning" | "flowerShop" | "everyOccasion";

export type HeroSlide = {
  /** Also the message key: `home.hero.slides.<id>.{eyebrow,heading,body,cta,alt}`. */
  id: HeroSlideId;
  /** Flowers first; people may appear but never facial details (constitution Principle VII). */
  image: StaticImageData;
  /** Where the slide's button leads (an existing page). */
  href: "/shop" | "/occasions";
};

/**
 * Home hero slides in display order (specs/003-design-system data-model.md; design polish
 * 2026-11-19): the flower market, a stall full of wrapped bouquets, and wrapped tulips leading to
 * the occasions. Real-life photos, sources in src/assets/images/CREDITS.md.
 */
export const HERO_SLIDES: readonly HeroSlide[] = [
  { id: "studioMorning", image: studioMorning, href: "/shop" },
  { id: "flowerShop", image: flowerShop, href: "/shop" },
  { id: "everyOccasion", image: wrappedBouquet, href: "/occasions" },
];

/** Time each slide stays before the next one, when autoplay runs (FR-014: at least 6 s). */
export const HERO_AUTOPLAY_DELAY_MS = 7000;
