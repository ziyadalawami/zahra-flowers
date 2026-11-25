type AccountSectionProps = {
  id: string;
  heading: string;
  description?: string;
  children: React.ReactNode;
};

/**
 * One section of the account page (specs/009-user-profile FR-001, contracts/ui-account.md
 * "AccountSection"): an anchored, labelled region the address actions link back to.
 */
export function AccountSection({ id, heading, description, children }: AccountSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="flex scroll-mt-24 flex-col gap-6 border-t border-border pt-10 first:border-t-0 first:pt-0">
      <div className="flex flex-col gap-2">
        <h2 id={headingId} className="font-display text-2xl text-foreground sm:text-3xl">
          {heading}
        </h2>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
