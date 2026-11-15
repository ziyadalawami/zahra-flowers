import { cn } from "@/lib/utils";

type SpinnerProps = { className?: string };

/** Decorative spinner; pair it with visible text that says what is happening. */
export function Spinner({ className }: SpinnerProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-e-transparent",
        className,
      )}
    />
  );
}
