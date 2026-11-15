import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageSectionProps = {
  title: string;
  body: string;
  /** Actions under the text, e.g. buttons. */
  children?: ReactNode;
  /** `alert` for error pages so the message is announced. */
  role?: "alert";
  className?: string;
};

/**
 * Simple text page in the garden style (specs/003-design-system FR-010): soft blush and leaf
 * light behind a display heading. Used by placeholder, 404, and error pages.
 */
export function PageSection({ title, body, children, role, className }: PageSectionProps) {
  return (
    <section role={role} className={cn("relative isolate overflow-hidden", className)}>
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <div className="absolute -top-24 -start-24 size-80 rounded-full bg-secondary blur-3xl" />
        <div className="absolute top-10 -end-20 size-72 rounded-full bg-accent blur-3xl" />
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:py-28">
        <h1 className="text-4xl leading-tight text-foreground break-words sm:text-5xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground break-words">
          {body}
        </p>
        {children ? <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div> : null}
      </div>
    </section>
  );
}
