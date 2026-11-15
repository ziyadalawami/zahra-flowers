import type { ReactNode } from "react";

type StyleGuideSectionProps = {
  id: string;
  title: string;
  children: ReactNode;
};

/** One titled block of the style guide, linkable by `#id`. */
export function StyleGuideSection({ id, title, children }: StyleGuideSectionProps) {
  return (
    <section aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t border-border py-12 sm:py-16">
      <h2 id={`${id}-heading`} className="text-3xl text-foreground sm:text-4xl">
        {title}
      </h2>
      <div className="mt-8 flex flex-col gap-10">{children}</div>
    </section>
  );
}

/** A small heading inside a section, e.g. "Variants". */
export function StyleGuideSubheading({ children }: { children: ReactNode }) {
  return (
    <h3 className="label-caps mb-4 font-sans text-muted-foreground">
      {children}
    </h3>
  );
}
