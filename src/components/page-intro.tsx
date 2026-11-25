import type { ReactNode } from "react";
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
  /** The small tracked line above the heading: a label, a link back up, or the checkout steps. */
  eyebrow?: ReactNode;
  /** Draw the short rule before a label eyebrow (a link back up carries its own arrow). */
  rule?: boolean;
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
 * words only: a small tracked eyebrow after a short rule, the page's heading at the size used by
 * About and Contact with its accent word in the brand colour, and one line of text. The story
 * pages (About, Contact) open with a photo instead but share the eyebrow, rule and heading. The
 * words rise in once on load (`hero-enter`).
 */
export function PageIntro({ id, eyebrow, rule = true, title, body, bodySlot, slot }: PageIntroProps) {
  return (
    <section
      data-slot={slot}
      aria-labelledby={id}
      className="mx-auto w-full max-w-6xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16"
    >
      <div className="hero-enter flex flex-col items-start">
        {eyebrow ? (
          <PageEyebrow rule={rule} className="mb-5">
            {eyebrow}
          </PageEyebrow>
        ) : null}
        <h1
          id={id}
          className={`max-w-3xl ${PAGE_TITLE_CLASSES}`}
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

/** The small tracked line above a page heading, after a short rule (PageIntro, the auth pages). */
export function PageEyebrow({
  children,
  rule = true,
  className,
}: {
  children: ReactNode;
  rule?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("label-caps flex items-center gap-3 text-primary", className)}>
      {rule ? <span aria-hidden="true" className="h-px w-10 bg-primary/50" /> : null}
      {children}
    </div>
  );
}
