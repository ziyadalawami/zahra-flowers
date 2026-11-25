import type { ReactNode } from "react";

type AuthPanelProps = {
  heading: string;
  body?: ReactNode;
  /** `status` for results announced after an action (e.g. "Check your email"). */
  role?: "status";
  children?: ReactNode;
};

/** Heading + text + actions for result and status states on auth pages. */
export function AuthPanel({ heading, body, role, children }: AuthPanelProps) {
  return (
    <section role={role} className="flex flex-col gap-4">
      <h1 className={AUTH_HEADING_CLASSES}>
        {heading}
      </h1>
      {body ? <p className="leading-relaxed text-muted-foreground break-words">{body}</p> : null}
      {children ? <div className="flex flex-col gap-4">{children}</div> : null}
    </section>
  );
}

/**
 * Page heading on auth pages: the display face and Arabic sizing of `PAGE_TITLE_CLASSES`, one
 * step smaller to fit the card (redesign 2026-11-25).
 */
export const AUTH_HEADING_CLASSES =
  "text-4xl leading-[1.05] break-words text-foreground sm:text-5xl [&:lang(ar)]:text-3xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-4xl [&_em]:text-primary";

/** Text link styled for auth pages. */
export const AUTH_LINK_CLASSES =
  "inline-flex min-h-11 items-center rounded-sm font-medium text-primary decoration-primary/40 decoration-2 underline-offset-4 hover:underline";
