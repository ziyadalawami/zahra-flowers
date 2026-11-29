"use client";

import { Popover as PopoverPrimitive } from "radix-ui";
import { useRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui Popover on Radix, restyled for the garden theme (specs/007-checkout research R3).
 * Radix moves focus into the content, closes on Escape and outside clicks, and returns focus to
 * the trigger. `align="start"` follows the reading direction. The content grows from the trigger
 * and shrinks back (globals.css, "Account menu and popovers"); opened or closed from the keyboard,
 * it is instant: the trigger and the content carry `data-instant` after a key press.
 */

function Popover(props: ComponentProps<typeof PopoverPrimitive.Root>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({ onKeyDown, onPointerDown, ...props }: ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return (
    <PopoverPrimitive.Trigger
      data-slot="popover-trigger"
      data-popover-trigger=""
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") event.currentTarget.setAttribute("data-instant", "");
        onKeyDown?.(event);
      }}
      onPointerDown={(event) => {
        event.currentTarget.removeAttribute("data-instant");
        onPointerDown?.(event);
      }}
      {...props}
    />
  );
}

function PopoverContent({
  className,
  align = "start",
  sideOffset = 6,
  onKeyDown,
  onEscapeKeyDown,
  ref,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        ref={(node) => {
          contentRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        align={align}
        sideOffset={sideOffset}
        // A key that closes it closes it at once. Radix handles Escape before the content's own key
        // handler, so Escape is marked here, before it closes: marking it after would cancel the
        // closing animation that Radix waits for, and the popover would stay.
        onEscapeKeyDown={(event) => {
          contentRef.current?.setAttribute("data-instant", "");
          onEscapeKeyDown?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") event.currentTarget.setAttribute("data-instant", "");
          onKeyDown?.(event);
        }}
        className={cn(
          "z-50 w-auto rounded-md border border-border bg-popover p-3 text-popover-foreground shadow-soft outline-none",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverTrigger };
