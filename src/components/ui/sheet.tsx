"use client";

import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Sheet on Radix Dialog, restyled for the garden theme and both reading directions
 * (specs/005-shop-discovery research R7). It slides in from the inline end, so from the right in
 * English and from the left in Arabic. Radix traps focus, closes on Escape and outside clicks,
 * and returns focus to the trigger. Labels come in as props: literal text is a lint error.
 */

function Sheet(props: ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger(props: ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose(props: ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetOverlay({ className, ...props }: ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-foreground/30 data-[state=closed]:animate-[sheet-fade-out_150ms_var(--ease-out)] data-[state=open]:animate-[sheet-fade-in_200ms_var(--ease-out)]",
        className,
      )}
      {...props}
    />
  );
}

type SheetContentProps = ComponentProps<typeof SheetPrimitive.Content> & {
  /** Accessible name of the close button. */
  closeLabel: string;
};

function SheetContent({ className, children, closeLabel, ...props }: SheetContentProps) {
  return (
    <SheetPrimitive.Portal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed inset-y-0 end-0 z-50 flex h-full w-[min(24rem,88vw)] flex-col border-s border-border bg-background shadow-lg",
          "data-[state=closed]:animate-[sheet-out_200ms_var(--ease-drawer)] data-[state=open]:animate-[sheet-in_300ms_var(--ease-drawer)] motion-reduce:data-[state=closed]:animate-[sheet-fade-out_150ms_var(--ease-out)] motion-reduce:data-[state=open]:animate-[sheet-fade-in_200ms_var(--ease-out)]",
          className,
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close
          aria-label={closeLabel}
          className="absolute top-3 end-3 inline-flex size-11 items-center justify-center rounded-sm text-foreground transition-colors duration-150 hover:text-primary"
        >
          <XIcon aria-hidden="true" strokeWidth={1.25} className="size-6" />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

function SheetHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("border-b border-border px-5 pt-5 pb-4 pe-16", className)} {...props} />;
}

function SheetFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="sheet-footer" className={cn("mt-auto border-t border-border px-5 py-4", className)} {...props} />;
}

function SheetTitle({ className, ...props }: ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-display text-2xl leading-tight text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({ className, ...props }: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger };
