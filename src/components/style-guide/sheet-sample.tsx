"use client";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type SheetSampleProps = {
  openLabel: string;
  closeLabel: string;
  title: string;
  body: string;
  actionLabel: string;
};

/** The side panel on the style guide (specs/005-shop-discovery T055): it opens from the inline end. */
export function SheetSample({ openLabel, closeLabel, title, body, actionLabel }: SheetSampleProps) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">{openLabel}</Button>
      </SheetTrigger>
      <SheetContent closeLabel={closeLabel}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{body}</SheetDescription>
        </SheetHeader>
        <div className="flex-1" />
        <SheetFooter>
          <Button className="w-full">{actionLabel}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
