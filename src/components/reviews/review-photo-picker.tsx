"use client";

import { XIcon } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useHydrated } from "@/components/admin/use-hydrated";
import { Button } from "@/components/ui/button";
import { shrinkPhoto, type ShrinkError } from "@/lib/photos/shrink-photo";
import type { ReviewPhotoView } from "@/lib/reviews/localize-review";
import {
  ACCEPTED_PHOTO_MIME_TYPES,
  fitLongSide,
  isLargeEnough,
  MAX_NO_SCRIPT_REVIEW_PHOTOS_MB,
  MAX_REVIEW_PHOTO_BYTES,
  MAX_REVIEW_PHOTO_MB,
  MAX_REVIEW_PHOTOS,
  MIN_REVIEW_PHOTO_SHORT_SIDE,
  REVIEW_PHOTO_MAX_LONG_SIDE,
} from "@/lib/reviews/review-photo-rules";

const ACCEPTED_TYPES = ACCEPTED_PHOTO_MIME_TYPES.split(",");

type Chosen = { key: string; file: File; preview: string; name: string };
type ChosenError = { key: string; name: string; error: ShrinkError };

type ReviewPhotoPickerProps = {
  /** The review's current photos (an edit). */
  kept: readonly ReviewPhotoView[];
  /** The reviewer's display name, for the thumbnails' alt text. */
  name: string;
  /** A field-level error (too many photos) and the server's per-photo errors, already worded. */
  error: string | null;
  photoErrors: readonly string[];
};

/**
 * Photos for a review (specs/017-product-reviews FR-005, research R8, contracts/ui-reviews.md
 * "ReviewPhotoPicker"). Current photos each have a native "Remove" checkbox. New photos go through
 * a file input. With JavaScript each file is checked and shrunk in the browser (long side 1600 px,
 * JPEG), previewed, and written into a hidden file input before the form is sent; the total is
 * held at four. Without JavaScript the plain input sends the files as chosen.
 */
export function ReviewPhotoPicker({ kept, name, error, photoErrors }: ReviewPhotoPickerProps) {
  const t = useTranslations("reviews");
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const hydrated = useHydrated();
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [chosenErrors, setChosenErrors] = useState<ChosenError[]>([]);
  const [busy, setBusy] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const submitInput = useRef<HTMLInputElement>(null);

  // The hidden input carries the shrunk files in the form post.
  useEffect(() => {
    const input = submitInput.current;
    if (!input || typeof DataTransfer === "undefined") return;
    const transfer = new DataTransfer();
    for (const photo of chosen) transfer.items.add(photo.file);
    input.files = transfer.files;
  }, [chosen]);

  // Release the preview URLs when they are no longer shown.
  useEffect(() => () => chosen.forEach((photo) => URL.revokeObjectURL(photo.preview)), [chosen]);

  const keptCount = kept.filter((photo) => !removed.has(photo.id)).length;
  const total = keptCount + chosen.length;
  const room = Math.max(0, MAX_REVIEW_PHOTOS - total);

  function errorText(key: ShrinkError): string {
    switch (key) {
      case "photoType":
        return t("errors.photoType");
      case "photoTooLarge":
        return t("errors.photoTooLarge", { mb: MAX_REVIEW_PHOTO_MB });
      case "photoTooSmall":
        return t("errors.photoTooSmall", { px: MIN_REVIEW_PHOTO_SHORT_SIDE });
      default:
        return t("errors.photoUnreadable");
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setBusy(true);
    const added: Chosen[] = [];
    const errors: ChosenError[] = [];
    let overflow = false;
    for (const file of files) {
      // Files beyond the four are reported once as "too many", not one by one.
      if (added.length >= room) {
        overflow = true;
        continue;
      }
      const key = `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`;
      const result = await shrinkPhoto(file, {
        acceptedTypes: ACCEPTED_TYPES,
        maxBytes: MAX_REVIEW_PHOTO_BYTES,
        isLargeEnough,
        layout: (width, height) => ({
          source: { left: 0, top: 0, width, height },
          output: fitLongSide(width, height, REVIEW_PHOTO_MAX_LONG_SIDE),
        }),
        quality: 0.9,
      });
      if (result.ok) added.push({ key, file: result.file, preview: URL.createObjectURL(result.file), name: file.name });
      else errors.push({ key, name: file.name, error: result.error });
    }
    setChosen((current) => [...current, ...added]);
    setChosenErrors(errors);
    setTooMany(overflow);
    setBusy(false);
  }

  const describedBy = [hintId, error || tooMany || photoErrors.length > 0 ? errorId : null].filter(Boolean).join(" ");

  return (
    <div data-slot="review-photo-picker" className="flex flex-col gap-3">
      <label htmlFor={inputId} className="text-sm font-medium text-foreground">
        {t("form.photosLabel")}
      </label>
      <p id={hintId} className="text-sm text-muted-foreground">
        {t("form.photosHint", { max: MAX_REVIEW_PHOTOS, mb: MAX_REVIEW_PHOTO_MB })}
        {hydrated ? null : <> {t("form.noScriptPhotos", { mb: MAX_NO_SCRIPT_REVIEW_PHOTOS_MB })}</>}
      </p>

      {kept.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-foreground">{t("form.keepLabel")}</legend>
          <ul className="flex flex-wrap gap-3">
            {kept.map((photo, index) => (
              <li key={photo.id} className="flex flex-col gap-1">
                <input type="hidden" name="keepPhoto" value={photo.id} />
                <Image
                  src={photo.thumbPath}
                  alt={t("photo.alt", { number: index + 1, name })}
                  width={photo.thumbWidth}
                  height={photo.thumbHeight}
                  unoptimized
                  className={`size-20 rounded-sm border border-border object-cover transition-opacity duration-150 ${removed.has(photo.id) ? "opacity-40" : ""}`}
                />
                <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    name="removePhoto"
                    value={photo.id}
                    className="size-4 accent-primary"
                    onChange={(event) => {
                      const next = new Set(removed);
                      if (event.target.checked) next.add(photo.id);
                      else next.delete(photo.id);
                      setRemoved(next);
                    }}
                  />
                  {t("form.removePhoto", { number: index + 1 })}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : null}

      {hydrated && chosen.length > 0 ? (
        <ul className="flex flex-wrap gap-3">
          {chosen.map((photo) => (
            <li key={photo.key} className="relative">
              {/* A local preview (blob: URL); next/image cannot optimise it. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.preview} alt={photo.name} className="size-20 rounded-sm border border-border object-cover" />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t("form.removeNew", { name: photo.name })}
                onClick={() => setChosen((current) => current.filter((item) => item.key !== photo.key))}
                className="absolute -end-2 -top-2 size-8 rounded-full bg-card"
              >
                <XIcon aria-hidden="true" strokeWidth={1.25} className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <input
        id={inputId}
        type="file"
        name={hydrated ? undefined : "photos"}
        multiple
        accept={ACCEPTED_PHOTO_MIME_TYPES}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        disabled={hydrated && (room === 0 || busy)}
        onChange={hydrated ? choose : undefined}
        className="text-sm text-foreground file:me-3 file:min-h-11 file:cursor-pointer file:rounded-sm file:border file:border-input file:bg-card file:px-4 file:text-foreground disabled:opacity-60"
      />
      {hydrated ? <input ref={submitInput} type="file" name="photos" multiple hidden tabIndex={-1} aria-hidden="true" /> : null}
      {hydrated ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("form.photoCount", { count: total, max: MAX_REVIEW_PHOTOS })}
        </p>
      ) : null}

      {error || tooMany || photoErrors.length > 0 || chosenErrors.length > 0 ? (
        <ul id={errorId} className="flex flex-col gap-1 text-sm text-destructive" aria-live="polite">
          {error ? <li>{error}</li> : null}
          {tooMany && !error ? <li>{t("errors.tooManyPhotos", { max: MAX_REVIEW_PHOTOS })}</li> : null}
          {photoErrors.map((message) => (
            <li key={message}>{message}</li>
          ))}
          {chosenErrors.map((item) => (
            <li key={item.key}>
              {t.rich("form.namedPhotoError", {
                name: () => <bdi>{item.name}</bdi>,
                message: errorText(item.error),
              })}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
