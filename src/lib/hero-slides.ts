import type { StaticImageData } from "next/image";
import dahliaBouquet from "@/assets/images/hero/dahlia-bouquet.jpg";
import darkBouquet from "@/assets/images/hero/dark-bouquet.jpg";
import flowerMarket from "@/assets/images/hero/flower-market.jpg";
import hydrangeaGarden from "@/assets/images/hero/hydrangea-garden.jpg";
import peoniesGreen from "@/assets/images/hero/peonies-green.jpg";

export type HeroSlideId =
  | "darkBouquet"
  | "flowerMarket"
  | "hydrangeaGarden"
  | "peoniesGreen"
  | "dahliaBouquet";

export type HeroSlide = {
  /** Also the message key: `home.hero.slides.<id>.{eyebrow,heading,body,cta,alt}`. */
  id: HeroSlideId;
  /** Flowers only: no people, hands, or faces (constitution Principle VII, FR-018). */
  image: StaticImageData;
  /** Where the slide's button leads (an existing page). */
  href: "/shop" | "/about" | "/contact";
};

/**
 * Home hero slides in display order (specs/003-design-system data-model.md). Placeholder CC0
 * photos; sources are in src/assets/images/CREDITS.md.
 */
export const HERO_SLIDES: readonly HeroSlide[] = [
  { id: "darkBouquet", image: darkBouquet, href: "/shop" },
  { id: "flowerMarket", image: flowerMarket, href: "/shop" },
  { id: "hydrangeaGarden", image: hydrangeaGarden, href: "/about" },
  { id: "peoniesGreen", image: peoniesGreen, href: "/shop" },
  { id: "dahliaBouquet", image: dahliaBouquet, href: "/contact" },
];

/** Time each slide stays before the next one, when autoplay runs (FR-014: at least 6 s). */
export const HERO_AUTOPLAY_DELAY_MS = 7000;
