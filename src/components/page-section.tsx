import type { ReactNode } from "react";
import { PAGE_TITLE_CLASSES } from "@/components/page-intro";
import { cn } from "@/lib/utils";

type PageSectionProps = {
  /** The page's one heading; an `<em>` in it is the accent word. */
  title: ReactNode;
  /** The small tracked line above the heading, between two short rules. */
  eyebrow?: string;
  body: string;
  /** Actions under the text, e.g. buttons. */
  children?: ReactNode;
  /** `alert` for error pages so the message is announced. */
  role?: "alert";
  className?: string;
};

/**
 * Simple text page in the garden style (specs/003-design-system FR-010): soft blush and leaf
 * light behind a display heading. Used by placeholder, 404, and error pages. The eyebrow and the
 * heading size match the other pages' openings (`PAGE_TITLE_CLASSES`, redesign 2026-11-25),
 * centred here, so the eyebrow has a rule on both sides.
 */
export function PageSection({ title, eyebrow, body, children, role, className }: PageSectionProps) {
  return (
    <section role={role} className={cn("relative isolate overflow-hidden", className)}>
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <div className="absolute -top-24 -start-24 size-80 rounded-full bg-secondary blur-3xl" />
        <div className="absolute top-10 -end-20 size-72 rounded-full bg-accent blur-3xl" />
      </div>
      <div className="hero-enter mx-auto w-full max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:py-28">
        {eyebrow ? (
          <div className="label-caps mb-5 flex items-center justify-center gap-3 text-primary">
            <span aria-hidden="true" className="h-px w-10 bg-primary/50" />
            {eyebrow}
            <span aria-hidden="true" className="h-px w-10 bg-primary/50" />
          </div>
        ) : null}
        <h1 className={PAGE_TITLE_CLASSES}>{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground break-words">
          {body}
        </p>
        {children ? <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div> : null}
      </div>
    </section>
  );
}
