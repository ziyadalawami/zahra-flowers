import type { StaticImageData } from "next/image";
import studioMorning from "@/assets/images/hero/studio-morning.jpg";
import studioMorningPhone from "@/assets/images/hero/studio-morning-phone.jpg";

/**
 * The home hero's one photo (brand round 2026-11-27, board option "H1, market"; it replaced the
 * three-photo slider). Its words are `home.hero.{heading,body,cta,alt}`. Flowers first; people may
 * appear but never facial details (constitution Principle VII). Source in
 * src/assets/images/CREDITS.md.
 */
export const HOME_HERO: { image: StaticImageData; phoneImage: StaticImageData; href: "/shop" } = {
  image: studioMorning,
  // The centre of `image`, the part a portrait phone shows anyway (`npm run photos:prepare`
  // cuts it; mobile-perf 2026-11-30): phones fetch half the pixels for the same picture.
  phoneImage: studioMorningPhone,
  href: "/shop",
};
