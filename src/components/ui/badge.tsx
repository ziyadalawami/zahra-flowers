import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Badge, restyled for the garden theme (specs/011-product-inventory
 * contracts/ui-stock.md). A small rectangular label in the tracked-capitals style. Callers pass
 * the text; colour is never the only signal.
 */
const badgeVariants = cva(
  "label-caps inline-flex w-fit shrink-0 items-center gap-1 rounded-sm border px-2 py-0.5 whitespace-nowrap",
  {
    variants: {
      variant: {
        muted: "border-border bg-muted text-muted-foreground",
        warning: "border-warning/30 bg-[color-mix(in_srgb,var(--warning)_8%,var(--card))] text-warning",
        "destructive-outline": "border-destructive bg-card text-destructive",
      },
    },
    defaultVariants: {
      variant: "muted",
    },
  },
);

function Badge({ className, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
