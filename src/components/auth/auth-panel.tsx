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
      <h1 className="text-2xl font-semibold tracking-tight text-ink break-words sm:text-3xl">
        {heading}
      </h1>
      {body ? <p className="leading-relaxed text-muted break-words">{body}</p> : null}
      {children ? <div className="flex flex-col gap-4">{children}</div> : null}
    </section>
  );
}

/** Text link styled for auth pages. */
export const AUTH_LINK_CLASSES =
  "inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline";
