import type { AppLocale } from "@/i18n/routing";
import { getDirection } from "@/i18n/locale-config";
import { cn } from "@/lib/utils";

/** A twin's size beside a page or section heading (the home sections and the page openings). */
export const TWIN_HEADING_SIZE_CLASSES =
  "text-[3.5rem] sm:text-[4.5rem] lg:text-[6.5rem] lg:whitespace-nowrap [&:lang(ar)]:text-[3.25rem] sm:[&:lang(ar)]:text-[4rem] lg:[&:lang(ar)]:text-[5.5rem]";

/** Pulls the heading up over the lower part of the twin above it. */
export const TWIN_OVERLAP_CLASSES = "relative -mt-[0.6em] [&:lang(ar)]:-mt-[0.45em]";

type TwinWordProps = {
  /** The word in the other language, read from that language's messages. */
  text: string;
  /** The other language, so the word gets its own fonts and direction. */
  locale: AppLocale;
  className?: string;
};

/**
 * Zahra's signature (brand round 2026-11-27, "twin script"): a section's name in the store's
 * other language, large and faint beside its heading. It comes from the other locale's
 * messages under the same key, so each message file holds only its own language. It is
 * decorative and hidden from assistive tech; the heading next to it is the real label. The
 * letters are drawn by CSS (`content: attr(data-twin)` in globals.css), like an ornament, so
 * they are not page text: contrast rules and copy and paste skip them.
 */
export function TwinWord({ text, locale, className }: TwinWordProps) {
  return (
    <span
      aria-hidden="true"
      lang={locale}
      dir={getDirection(locale)}
      data-twin={text}
      className={cn("twin-word", className)}
    />
  );
}
