import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Input, restyled: 44 px tall, `input` border (3:1 contrast), soft focus halo on top of
 * the global focus ring, destructive border when `aria-invalid`.
 */
function Input({ className, type, ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "min-h-11 w-full min-w-0 rounded-lg border border-input bg-card px-4 py-2 text-base text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:shadow-[0_0_0_4px_rgb(162_74_91/0.15)] disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive aria-invalid:shadow-[0_0_0_3px_rgb(180_35_24/0.12)]",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
