"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type DialogSampleProps = {
  openLabel: string;
  closeLabel: string;
  title: string;
  body: string;
};

/** The centred dialog on the style guide (specs/017-product-reviews T003), used by the review photo viewer. */
export function DialogSample({ openLabel, closeLabel, title, body }: DialogSampleProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{openLabel}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={closeLabel} className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
