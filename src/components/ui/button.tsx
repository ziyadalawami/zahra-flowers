import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Button, restyled for the garden theme (specs/003-design-system research R3):
 * soft corners (brand round 2026-11-27; it lifts a pixel on hover and presses to 97% on click, the
 * animate skill's press: 160 ms, strong ease-out), theme tokens,
 * and 44 px tall at the default and large sizes. Focus uses the
 * global `:focus-visible` ring from globals.css.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent whitespace-nowrap [transition:color_200ms_ease,background-color_200ms_ease,border-color_200ms_ease,translate_200ms_var(--ease-out),scale_160ms_var(--ease-out)] select-none hover:-translate-y-px active:translate-y-0 active:scale-[0.97] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "label-text bg-primary text-primary-foreground shadow-[0_6px_18px_-8px_var(--primary)] hover:bg-secondary-foreground",
        secondary: "label-text bg-secondary text-secondary-foreground hover:bg-[color-mix(in_srgb,var(--secondary),var(--secondary-foreground)_10%)]",
        outline:
          "label-text border-primary/50 bg-transparent text-primary hover:border-primary hover:bg-primary hover:text-primary-foreground",
        ghost: "label-text text-foreground hover:bg-secondary hover:text-secondary-foreground",
        link: "rounded-sm px-0 text-base font-medium text-primary underline-offset-4 hover:underline",
        destructive: "label-text bg-destructive text-white hover:bg-[color-mix(in_srgb,var(--destructive),black_20%)]",
      },
      size: {
        sm: "h-9 px-4",
        default: "min-h-11 px-6 py-2",
        lg: "min-h-12 px-9 py-3",
        icon: "size-11",
        "icon-sm": "size-9",
      },
    },
    compoundVariants: [{ variant: "link", className: "h-auto min-h-11 px-0" }],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (e.g. a `Link`) with button styles instead of a `<button>`. */
    asChild?: boolean;
  };

function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      data-variant={variant ?? "default"}
      data-size={size ?? "default"}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
