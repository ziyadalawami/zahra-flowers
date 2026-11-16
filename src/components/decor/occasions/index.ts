import type { ComponentType } from "react";
import type { OccasionSlug } from "@/lib/catalog/occasions";
import { AnniversaryIllustration } from "./anniversary";
import { CongratulationsIllustration } from "./congratulations";
import type { OccasionIllustrationProps } from "./frame";
import { GetWellSoonIllustration } from "./get-well-soon";
import { GraduationIllustration } from "./graduation";
import { JustBecauseIllustration } from "./just-because";
import { NewBabyIllustration } from "./new-baby";
import { SympathyIllustration } from "./sympathy";
import { ThankYouIllustration } from "./thank-you";

/**
 * One garden-style illustration per occasion (specs/005-shop-discovery FR-003, research R14).
 * The `Record` type makes a missing slug a type error; `catalog-seed.test.ts` also checks every
 * seeded occasion has one.
 */
export const OCCASION_ILLUSTRATIONS: Record<OccasionSlug, ComponentType<OccasionIllustrationProps>> = {
  anniversary: AnniversaryIllustration,
  graduation: GraduationIllustration,
  "new-baby": NewBabyIllustration,
  "get-well-soon": GetWellSoonIllustration,
  "thank-you": ThankYouIllustration,
  congratulations: CongratulationsIllustration,
  sympathy: SympathyIllustration,
  "just-because": JustBecauseIllustration,
};
