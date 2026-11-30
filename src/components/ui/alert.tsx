import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Alert, restyled. It sets no `role`: callers choose `alert` or `status` so screen
 * readers announce it the right way (the auth forms rely on this). It sits in a `reveal` wrapper:
 * when a notice appears, its space opens so the content below glides down, and the notice fades
 * in inside it (globals.css, "Notices"; design-motion 2026-11-29). Props, the ref and `className`
 * go to the notice itself.
 */
const alertVariants = cva(
  "group relative grid w-full gap-1 rounded-md border px-4 py-3 text-start text-sm has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:mt-0.5 *:[svg]:size-4 *:[svg]:text-current",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        destructive: "border-destructive/30 bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] text-destructive",
        success: "border-success/30 bg-accent text-success",
        warning: "border-warning/30 bg-[color-mix(in_srgb,var(--warning)_6%,var(--card))] text-warning",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Alert({
  className,
  variant,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div data-slot="alert-reveal" className="reveal">
      <div data-slot="alert" className={cn(alertVariants({ variant }), className)} {...props} />
    </div>
  );
}

function AlertTitle({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("font-medium break-words group-has-[>svg]:col-start-2", className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-sm leading-relaxed break-words [&_a]:underline", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription };
