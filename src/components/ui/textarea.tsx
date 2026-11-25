import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** shadcn/ui Textarea, restyled to match `Input` (specs/007-checkout contracts/ui-checkout.md). */
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "min-h-24 w-full min-w-0 rounded-lg border border-input bg-card px-4 py-3 text-base text-foreground transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary focus-visible:shadow-[0_0_0_4px_rgb(162_74_91/0.15)] disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 aria-invalid:border-destructive aria-invalid:shadow-[0_0_0_3px_rgb(180_35_24/0.12)]",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
