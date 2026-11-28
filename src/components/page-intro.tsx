import type { ReactNode } from "react";
import { TWIN_HEADING_SIZE_CLASSES, TWIN_OVERLAP_CLASSES, TwinWord } from "@/components/brand/twin-word";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/**
 * The size of every page's one heading (redesign 2026-11-25): shopping pages, About, Contact, the
 * cart and checkout, and the auth pages. An `<em>` in it is the accent word.
 */
export const PAGE_TITLE_CLASSES =
  "text-[2.75rem] leading-[1.02] break-words text-foreground sm:text-6xl lg:text-7xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl lg:[&:lang(ar)]:text-6xl [&_em]:text-primary";

type PageIntroProps = {
  /** Id of the `<h1>`, which names the section. */
  id: string;
  /** The small line above the heading: a link back up or the checkout steps. */
  eyebrow?: ReactNode;
  /** The page's name in the other language, large and faint behind the heading (brand round
      2026-11-27). Shopping pages use it in place of a label eyebrow. */
  twin?: { text: string; locale: AppLocale };
  /** The page's one heading; an `<em>` in it is the accent word. */
  title: ReactNode;
  body?: string;
  /** `data-slot` of the body line. */
  bodySlot?: string;
  slot?: string;
};

/**
 * The opening of the shopping pages: shop, categories, the occasions overview and each occasion
 * (redesign 2026-11-25, consistency pass). These go straight to their photos, so they open with
 * words only: a small eyebrow, the page's heading at the size used by
 * About and Contact with its accent word in the brand colour, and one line of text. The story
 * pages (About, Contact) open with a photo instead but share the eyebrow, rule and heading. The
 * words rise in once on load (`hero-enter`).
 */
export function PageIntro({ id, eyebrow, twin, title, body, bodySlot, slot }: PageIntroProps) {
  return (
    <section
      data-slot={slot}
      aria-labelledby={id}
      className="mx-auto w-full max-w-6xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16"
    >
      <div className="hero-enter flex flex-col items-start">
        {eyebrow ? (
          // A twin word's tall marks (Arabic dots, the Latin ascenders) need more room under it.
          <PageEyebrow className={twin ? "mb-10 sm:mb-12" : "mb-5"}>
            {eyebrow}
          </PageEyebrow>
        ) : null}
        {twin ? <TwinWord text={twin.text} locale={twin.locale} className={TWIN_HEADING_SIZE_CLASSES} /> : null}
        <h1
          id={id}
          className={`max-w-3xl ${twin ? TWIN_OVERLAP_CLASSES : ""} ${PAGE_TITLE_CLASSES}`}
        >
          {title}
        </h1>
        {body ? (
          <p data-slot={bodySlot} className="mt-5 max-w-lg text-lg leading-relaxed break-words text-muted-foreground">{body}</p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * The small line above a page heading (PageIntro, the auth pages): a label, a link back up or the
 * checkout steps, in the plain label voice. The short rule before it went in the brand round of
 * 2026-11-27.
 */
export function PageEyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("label-text flex items-center gap-3 text-primary", className)}>
      {children}
    </div>
  );
}
