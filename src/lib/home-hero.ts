import type { StaticImageData } from "next/image";
import studioMorning from "@/assets/images/hero/studio-morning.jpg";

/**
 * The home hero's one photo (brand round 2026-11-27, board option "H1, market"; it replaced the
 * three-photo slider). Its words are `home.hero.{heading,body,cta,alt}`. Flowers first; people may
 * appear but never facial details (constitution Principle VII). Source in
 * src/assets/images/CREDITS.md.
 */
export const HOME_HERO: { image: StaticImageData; href: "/shop" } = {
  image: studioMorning,
  href: "/shop",
};
