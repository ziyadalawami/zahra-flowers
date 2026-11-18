import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  id: string;
  eyebrow: string;
  title: string;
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
        <h2 id={id} className="text-4xl leading-[1.1] text-foreground sm:text-5xl [&:lang(ar)]:leading-[1.4]">
          {title}
        </h2>
        {body ? <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">{body}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
