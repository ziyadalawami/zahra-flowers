import type { StaticImageData } from "next/image";
import getWellSoon from "@/assets/images/occasions/get-well-soon.jpg";
import graduation from "@/assets/images/occasions/graduation.jpg";
import justBecause from "@/assets/images/occasions/just-because.jpg";
import newBaby from "@/assets/images/occasions/new-baby.jpg";
import newHome from "@/assets/images/occasions/new-home.jpg";
import sympathy from "@/assets/images/occasions/sympathy.jpg";
import thankYou from "@/assets/images/occasions/thank-you.jpg";
import wedding from "@/assets/images/occasions/wedding.jpg";
import type { OccasionSlug } from "@/lib/catalog/occasions";

/**
 * One studio still life per occasion (constitution Principle VII as amended 2026-11-18; brief in
 * design/photo-brief.md). 4:5 portraits; the `Record` type makes a missing slug a type error and
 * `catalog-seed.test.ts` checks every seeded occasion has one. Alt text lives in the messages
 * under `occasions.photoAlt.<slug>`.
 */
export const OCCASION_PHOTOS: Record<OccasionSlug, StaticImageData> = {
  wedding,
  "new-home": newHome,
  graduation,
  "new-baby": newBaby,
  "get-well-soon": getWellSoon,
  "thank-you": thankYou,
  sympathy,
  "just-because": justBecause,
};

/** Message keys are camelCase, so each slug has its key under `occasions.photoAlt`. */
export const OCCASION_PHOTO_ALT_KEYS = {
  wedding: "wedding",
  "new-home": "newHome",
  graduation: "graduation",
  "new-baby": "newBaby",
  "get-well-soon": "getWellSoon",
  "thank-you": "thankYou",
  sympathy: "sympathy",
  "just-because": "justBecause",
} as const satisfies Record<OccasionSlug, string>;
