type ColorSwatchProps = {
  /** Translated color name, e.g. "Rose". */
  label: string;
  /** Token name, e.g. `primary` (used as `bg-primary`). */
  token: string;
  hex: string;
};

/** A color chip with its name, Tailwind token, and hex value (style guide, FR-021). */
export function ColorSwatch({ label, token, hex }: ColorSwatchProps) {
  return (
    <figure data-token={token} className="flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-soft">
      <div aria-hidden="true" className="h-20 border-b border-border" style={{ backgroundColor: hex }} />
      <figcaption className="flex flex-col gap-0.5 px-4 py-3">
        <span className="font-medium text-foreground">{label}</span>
        <code dir="ltr" className="text-start text-sm text-muted-foreground">
          {token}
        </code>
        <code dir="ltr" className="text-start text-sm text-muted-foreground uppercase">
          {hex}
        </code>
      </figcaption>
    </figure>
  );
}
