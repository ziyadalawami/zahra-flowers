import type { StaticImageData } from "next/image";
import readyToDeliver from "@/assets/images/hero/ready-to-deliver.jpg";
import studioMorning from "@/assets/images/hero/studio-morning.jpg";
import weddingTable from "@/assets/images/hero/wedding-table.jpg";
import wrappedBouquet from "@/assets/images/hero/wrapped-bouquet.jpg";

export type HeroSlideId = "studioMorning" | "wrappedBouquet" | "weddingTable" | "readyToDeliver";

export type HeroSlide = {
  /** Also the message key: `home.hero.slides.<id>.{eyebrow,heading,body,cta,alt}`. */
  id: HeroSlideId;
  /** Flowers only: no people, hands, or faces (constitution Principle VII, FR-018). */
  image: StaticImageData;
  /** Where the slide's button leads (an existing page). */
  href: "/shop" | "/about" | "/occasions/wedding";
};

/**
 * Home hero slides in display order (specs/003-design-system data-model.md). All four are taken
 * in the same studio so the hero reads as one place (design/photo-brief.md, "Hero").
 */
export const HERO_SLIDES: readonly HeroSlide[] = [
  { id: "studioMorning", image: studioMorning, href: "/shop" },
  { id: "wrappedBouquet", image: wrappedBouquet, href: "/shop" },
  { id: "weddingTable", image: weddingTable, href: "/occasions/wedding" },
  { id: "readyToDeliver", image: readyToDeliver, href: "/about" },
];

/** Time each slide stays before the next one, when autoplay runs (FR-014: at least 6 s). */
export const HERO_AUTOPLAY_DELAY_MS = 7000;
