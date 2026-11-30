"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useState, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ReviewPhotoView } from "@/lib/reviews/localize-review";
import { cn } from "@/lib/utils";

type ReviewPhotosProps = {
  photos: readonly ReviewPhotoView[];
  /** The reviewer's display name, for the alt text. */
  name: string;
  /** Show each photo's approval state (the author's and staff's views). */
  showState?: boolean;
  stateLabels?: Partial<Record<ReviewPhotoView["state"], string>>;
  className?: string;
};

/**
 * A review's photos as thumbnails (specs/017-product-reviews US3 scenario 5, research R6). Each is
 * a link to the full photo, so it works without JavaScript; after hydration a click opens the
 * photo in a dialog with previous/next buttons, Escape closes it and focus returns to the
 * thumbnail. Images are `unoptimized`: the optimizer would fetch without the viewer's cookies and
 * keep its own copy after a take-down.
 */
export function ReviewPhotos({ photos, name, showState = false, stateLabels = {}, className }: ReviewPhotosProps) {
  const t = useTranslations("reviews.photo");
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;

  const current = open === null ? null : photos[open];
  const alt = (index: number) => t("alt", { number: index + 1, name });

  function openPhoto(event: MouseEvent<HTMLAnchorElement>, index: number) {
    // Let modified clicks (new tab) behave like links.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    setOpen(index);
  }

  return (
    <>
      <ul data-slot="review-photos" className={cn("flex flex-wrap gap-2", className)}>
        {photos.map((photo, index) => (
          <li key={photo.id} className="flex flex-col gap-1">
            <a
              href={photo.fullPath}
              onClick={(event) => openPhoto(event, index)}
              aria-label={t("open", { number: index + 1, name })}
              className={cn(
                "block overflow-hidden rounded-sm border border-border bg-muted transition-colors duration-150 hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                photo.state === "REJECTED" && showState ? "opacity-60" : null,
              )}
            >
              <Image
                src={photo.thumbPath}
                alt={alt(index)}
                width={photo.thumbWidth}
                height={photo.thumbHeight}
                unoptimized
                loading="lazy"
                className="size-20 object-cover sm:size-24"
              />
            </a>
            {showState && stateLabels[photo.state] ? (
              <span className="text-xs text-muted-foreground">{stateLabels[photo.state]}</span>
            ) : null}
          </li>
        ))}
      </ul>
      <Dialog open={current !== null} onOpenChange={(next) => (next ? null : setOpen(null))}>
        {current !== null && open !== null ? (
          <DialogContent closeLabel={t("close")}>
            <DialogTitle className="text-xl">{t("title", { number: open + 1, total: photos.length, name })}</DialogTitle>
            <DialogDescription className="sr-only">{alt(open)}</DialogDescription>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <Image
                src={current.fullPath}
                alt={alt(open)}
                width={current.width}
                height={current.height}
                unoptimized
                className="max-h-[70dvh] w-auto rounded-sm object-contain"
              />
            </div>
            {photos.length > 1 ? (
              <div className="flex justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen((open + photos.length - 1) % photos.length)}
                >
                  <ChevronLeftIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
                  {t("previous")}
                </Button>
                <Button type="button" variant="outline" onClick={() => setOpen((open + 1) % photos.length)}>
                  {t("next")}
                  <ChevronRightIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
                </Button>
              </div>
            ) : null}
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}
