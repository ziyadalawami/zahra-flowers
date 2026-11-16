import { colorSwatch, type ColorKey } from "@/lib/catalog/colors";
import { cn } from "@/lib/utils";

type ColorSwatchProps = { color: ColorKey; className?: string };

/**
 * A small circle of a product color (specs/005-shop-discovery FR-020, research R13). Always shown
 * next to the color's translated name, so color is never the only cue; decorative itself. The
 * outline keeps white visible on the cream background.
 */
export function ColorSwatch({ color, className }: ColorSwatchProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="color-swatch"
      className={cn("inline-block size-5 shrink-0 rounded-full border border-border", className)}
      style={{ backgroundColor: colorSwatch(color) }}
    />
  );
}
