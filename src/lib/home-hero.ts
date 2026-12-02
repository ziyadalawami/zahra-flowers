import type { StaticImageData } from "next/image";
import floristStudio from "@/assets/images/hero/florist-studio.jpg";
import floristStudioPhone from "@/assets/images/hero/florist-studio-phone.jpg";

/**
 * The home hero's one photo (hero redesign 2026-12-02, board option A: a dim florist studio
 * with a tinted window, generated with Gemini by the owner; it replaced the market buckets). Its words are
 * `home.hero.{heading,body,cta,alt}`. Flowers first; people may appear but never facial details
 * (constitution Principle VII). Source in src/assets/images/CREDITS.md.
 */
export const HOME_HERO: { image: StaticImageData; phoneImage: StaticImageData; href: "/shop" } = {
  image: floristStudio,
  // The same scene framed for a portrait phone (its own 4:5 original, `npm run photos:prepare`),
  // so phones neither fetch nor lose the sides of the wide photo.
  phoneImage: floristStudioPhone,
  href: "/shop",
};
