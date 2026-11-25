import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  id: string;
  eyebrow: string;
  /** May hold an `<em>` accent word, set in the display italic and the brand colour. */
  title: ReactNode;
  body?: string;
  align?: "center" | "start";
  /** Shown at the inline end on wide screens (a "see all" link or the gallery arrows). */
  action?: ReactNode;
  className?: string;
};

/**
 * The heading block of a home page section: a small tracked eyebrow, a large serif title, and
 * an optional line of body text, so every section opens with the same quiet voice.
 */
export function SectionHeading({ id, eyebrow, title, body, align = "start", action, className }: SectionHeadingProps) {
  const centered = align === "center";
  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        centered ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className={cn("flex max-w-2xl flex-col gap-3", centered && "items-center")}>
        <p className="label-caps text-primary">{eyebrow}</p>
        <h2
          id={id}
          className="text-[2.75rem] leading-[1.02] text-foreground sm:text-6xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl [&_em]:text-primary"
        >
          {title}
        </h2>
        {body ? <p className="mt-1 max-w-xl text-lg leading-relaxed text-muted-foreground">{body}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
