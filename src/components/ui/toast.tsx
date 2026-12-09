"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { XIcon } from "lucide-react";
import { Toast as ToastPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn-style Toast on Radix Toast, restyled for the garden theme (specs/006-shopping-cart
 * research R10). Radix announces each toast, pauses its timer while the pointer or keyboard focus
 * is on it (and while the window is in the background), supports swipe to dismiss, and moves
 * focus to the viewport with F8. Labels come in as props: literal text is a lint error.
 */

const TOAST_DURATION_MS = 6000;

function ToastProvider(props: ComponentProps<typeof ToastPrimitive.Provider>) {
  return <ToastPrimitive.Provider duration={TOAST_DURATION_MS} swipeDirection="down" {...props} />;
}

function ToastViewport({ className, ...props }: ComponentProps<typeof ToastPrimitive.Viewport>) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        "fixed inset-x-4 bottom-4 z-50 flex max-h-screen flex-col gap-2 outline-none sm:inset-x-auto sm:end-6 sm:bottom-6 sm:w-96",
        className,
      )}
      {...props}
    />
  );
}

const toastVariants = cva(
  "soft-toast group pointer-events-auto relative flex w-full items-start gap-3 rounded-md border p-4 pe-14 shadow-lg data-[state=closed]:animate-[toast-out_200ms_var(--ease-out)_forwards] data-[swipe=cancel]:translate-y-0 data-[swipe=end]:translate-y-[var(--radix-toast-swipe-end-y)] data-[swipe=move]:translate-y-[var(--radix-toast-swipe-move-y)]",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        destructive:
          "border-destructive/30 bg-[color-mix(in_srgb,var(--destructive)_6%,var(--card))] text-destructive",
        // Something to be careful about rather than a failure, such as a send held while offline
        // (specs/023-offline-forms): the theme's amber, so it never reads as the rose error.
        warning:
          "border-[color-mix(in_srgb,var(--warning)_32%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,var(--card))] text-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Toast({
  className,
  variant,
  ...props
}: ComponentProps<typeof ToastPrimitive.Root> & VariantProps<typeof toastVariants>) {
  return <ToastPrimitive.Root data-slot="toast" className={cn(toastVariants({ variant }), className)} {...props} />;
}

function ToastTitle({ className, ...props }: ComponentProps<typeof ToastPrimitive.Title>) {
  return <ToastPrimitive.Title className={cn("text-sm font-medium break-words", className)} {...props} />;
}

function ToastDescription({ className, ...props }: ComponentProps<typeof ToastPrimitive.Description>) {
  return <ToastPrimitive.Description className={cn("text-sm break-words", className)} {...props} />;
}

function ToastAction({ className, ...props }: ComponentProps<typeof ToastPrimitive.Action>) {
  return <ToastPrimitive.Action className={cn("shrink-0", className)} {...props} />;
}

type ToastCloseProps = ComponentProps<typeof ToastPrimitive.Close> & {
  /** Accessible name of the close button. */
  closeLabel: string;
};

function ToastClose({ className, closeLabel, ...props }: ToastCloseProps) {
  return (
    <ToastPrimitive.Close
      aria-label={closeLabel}
      className={cn(
        "absolute top-1.5 end-1.5 inline-flex size-11 items-center justify-center rounded-sm text-current opacity-80 transition-opacity duration-150 hover:opacity-100",
        className,
      )}
      {...props}
    >
      <XIcon aria-hidden="true" strokeWidth={1.25} className="size-5" />
    </ToastPrimitive.Close>
  );
}

export { Toast, ToastAction, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport };
