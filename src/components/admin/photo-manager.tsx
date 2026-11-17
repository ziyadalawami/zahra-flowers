"use client";

import { ArrowDownIcon, ArrowUpIcon, LoaderCircleIcon, Trash2Icon } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { uploadProductPhotoAction, type PhotoUploadError } from "@/app/[locale]/admin/products/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INITIAL_ADMIN_ACTION_STATE } from "@/lib/admin/action-state";
import {
  ACCEPTED_PHOTO_MIME_TYPES,
  cropBox,
  MAX_NO_SCRIPT_PHOTO_MB,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_MB,
  MIN_PHOTO_HEIGHT,
  MIN_PHOTO_WIDTH,
  outputSize,
} from "@/lib/admin/photo-rules";
import { MAX_PRODUCT_IMAGES, MIN_PRODUCT_IMAGES, PHOTO_ALT_MAX } from "@/lib/catalog/catalog-limits";
import { useHydrated } from "./use-hydrated";

export type PhotoItemInput = {
  imageId?: string;
  fileId?: string;
  altEn: string;
  altAr: string;
  previewUrl: string;
  remove?: boolean;
  position?: string;
};

type PhotoItem = PhotoItemInput & { key: string };

type PhotoManagerProps = {
  initial: readonly PhotoItemInput[];
  productId?: string;
  /** The error for the whole list (`photoCount`, `photoUnavailable`…), translated. */
  listError: string | null;
  /** Translated alt-text errors by `"{index}.altEn"` / `"{index}.altAr"`. */
  altErrors: Readonly<Record<string, string>>;
  /** The no-JavaScript upload's result, translated. */
  uploadError: string | null;
  uploadNotice: string | null;
};

type UploadLine = { id: string; name: string; state: "uploading" | "error"; message: string };

const ACCEPTED_TYPES = ACCEPTED_PHOTO_MIME_TYPES.split(",");

type Prepared = { ok: true; file: File } | { ok: false; error: PhotoUploadError };

/**
 * Checks a photo in the browser and shrinks it to the stored 4:5 size before sending (research
 * R6), so uploads stay small. The server checks everything again (R5).
 */
async function preparePhoto(file: File): Promise<Prepared> {
  if (!ACCEPTED_TYPES.includes(file.type)) return { ok: false, error: "photoType" };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "photoTooLarge" };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, error: "photoUnreadable" };
  }
  try {
    if (bitmap.width < MIN_PHOTO_WIDTH || bitmap.height < MIN_PHOTO_HEIGHT) return { ok: false, error: "photoTooSmall" };
    const box = cropBox(bitmap.width, bitmap.height);
    const size = outputSize(box);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return { ok: false, error: "photoUnreadable" };
    context.drawImage(bitmap, box.left, box.top, box.width, box.height, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!blob) return { ok: false, error: "photoUnreadable" };
    const name = file.name.replace(/\.[^.]*$/, "") || "photo";
    return { ok: true, file: new File([blob], `${name}.jpg`, { type: "image/jpeg" }) };
  } finally {
    bitmap.close();
  }
}

/**
 * The product's photos (specs/008-admin-panel FR-008, FR-010, contracts/ui-admin.md): ordered
 * cards with previews, text alternatives in both languages, Move up/down and Remove buttons, and
 * "Add photos", which checks, shrinks and uploads each file in turn. Without JavaScript, a
 * `<noscript>` block offers one upload at a time, position numbers and Remove checkboxes.
 */
export function PhotoManager({ initial, productId, listError, altErrors, uploadError, uploadNotice }: PhotoManagerProps) {
  const t = useTranslations("admin.photos");
  const locale = useLocale();
  const hydrated = useHydrated();
  const baseId = useId();
  const counter = useRef(0);
  const nextKey = () => `${baseId}-${(counter.current += 1)}`;
  const [items, setItems] = useState<PhotoItem[]>(() =>
    initial.map((item, index) => ({ ...item, key: `${baseId}-initial-${index}` })),
  );
  const [uploads, setUploads] = useState<UploadLine[]>([]);
  const [announcement, setAnnouncement] = useState(uploadNotice ?? "");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const limits = { maxMb: MAX_PHOTO_MB, minWidth: MIN_PHOTO_WIDTH, minHeight: MIN_PHOTO_HEIGHT, max: 40 };
  const errorText = (error: PhotoUploadError | "uploadFailed", name: string) => t(`errors.${error}`, { ...limits, name });

  function focusLater(id: string) {
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  }

  function move(index: number, step: -1 | 1) {
    const target = index + step;
    if (target < 0 || target >= items.length) return;
    const moved = items[index];
    setItems((list) => {
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    const edge = (step === -1 && target === 0) || (step === 1 && target === items.length - 1);
    focusLater(`${moved.key}-${edge ? (step === -1 ? "down" : "up") : step === -1 ? "up" : "down"}`);
  }

  function remove(index: number) {
    const following = items[index + 1] ?? items[index - 1];
    setItems((list) => list.filter((_, position) => position !== index));
    focusLater(following ? `${following.key}-remove` : `${baseId}-add`);
  }

  async function addFiles(files: FileList | null) {
    if (!files) return;
    for (const file of Array.from(files)) {
      const id = nextKey();
      setUploads((lines) => [...lines, { id, name: file.name, state: "uploading", message: t("uploading", { name: file.name }) }]);
      setAnnouncement(t("uploading", { name: file.name }));
      const fail = (message: string) => {
        setUploads((lines) => lines.map((line) => (line.id === id ? { ...line, state: "error", message } : line)));
        setAnnouncement(message);
      };
      const prepared = await preparePhoto(file);
      if (!prepared.ok) {
        fail(errorText(prepared.error, file.name));
        continue;
      }
      const formData = new FormData();
      formData.set("locale", locale);
      if (productId) formData.set("productId", productId);
      formData.set("photo", prepared.file);
      try {
        const result = await uploadProductPhotoAction(INITIAL_ADMIN_ACTION_STATE, formData);
        const fileId = result.data?.fileId;
        const previewUrl = result.data?.previewUrl;
        if (result.status === "success" && fileId && previewUrl) {
          setItems((list) => [...list, { key: id, fileId, previewUrl, altEn: "", altAr: "" }]);
          setUploads((lines) => lines.filter((line) => line.id !== id));
          setAnnouncement(t("uploaded", { name: file.name }));
        } else {
          fail(errorText(result.data?.photoError ?? "uploadFailed", file.name));
        }
      } catch {
        fail(errorText("uploadFailed", file.name));
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const label = (index: number) => (index === 0 ? t("main") : index === 1 ? t("hover") : null);

  return (
    <div id="product-photos" data-slot="photo-manager" className="flex flex-col gap-4" tabIndex={-1}>
      <p id={`${baseId}-reminder`} className="rounded-sm border border-border bg-secondary/40 p-3 text-sm text-foreground">
        {t("reminder")}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("countHint", { min: MIN_PRODUCT_IMAGES, max: MAX_PRODUCT_IMAGES })}
      </p>

      {listError ? (
        <p id="product-photos-error" role="alert" className="text-sm font-medium text-destructive">
          {listError}
        </p>
      ) : null}

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-slot="photo-list">
        {items.map((item, index) => {
          const n = index + 1;
          const errorEn = altErrors[`${index}.altEn`] ?? null;
          const errorAr = altErrors[`${index}.altAr`] ?? null;
          const tag = label(index);
          return (
            <li key={item.key} data-slot="photo-card" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
              {item.imageId ? (
                <input type="hidden" name={`photos[${index}].imageId`} value={item.imageId} />
              ) : (
                <input type="hidden" name={`photos[${index}].fileId`} value={item.fileId ?? ""} />
              )}
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-foreground">{t("photoNumber", { n })}</span>
                {tag ? <span className="label-caps text-primary">{tag}</span> : null}
              </div>
              <div className="relative aspect-[4/5] w-full overflow-hidden rounded-sm bg-muted">
                <Image
                  src={item.previewUrl}
                  alt={t("preview", { n })}
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 20vw, (min-width: 640px) 40vw, 90vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`product-photos-${index}-altEn`} className="text-sm text-foreground">
                  {t("altEn")}
                </label>
                <Input
                  id={`product-photos-${index}-altEn`}
                  name={`photos[${index}].altEn`}
                  lang="en"
                  dir="ltr"
                  defaultValue={item.altEn}
                  maxLength={PHOTO_ALT_MAX * 2}
                  aria-invalid={errorEn ? true : undefined}
                  aria-describedby={errorEn ? `product-photos-${index}-altEn-error` : undefined}
                />
                {errorEn ? (
                  <p id={`product-photos-${index}-altEn-error`} className="text-sm font-medium text-destructive">
                    {errorEn}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`product-photos-${index}-altAr`} className="text-sm text-foreground">
                  {t("altAr")}
                </label>
                <Input
                  id={`product-photos-${index}-altAr`}
                  name={`photos[${index}].altAr`}
                  lang="ar"
                  dir="rtl"
                  defaultValue={item.altAr}
                  maxLength={PHOTO_ALT_MAX * 2}
                  aria-invalid={errorAr ? true : undefined}
                  aria-describedby={errorAr ? `product-photos-${index}-altAr-error` : undefined}
                />
                {errorAr ? (
                  <p id={`product-photos-${index}-altAr-error`} className="text-sm font-medium text-destructive">
                    {errorAr}
                  </p>
                ) : null}
              </div>
              {hydrated ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    id={`${item.key}-up`}
                    aria-label={t("moveUp", { n })}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUpIcon aria-hidden="true" strokeWidth={1.25} />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    id={`${item.key}-down`}
                    aria-label={t("moveDown", { n })}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDownIcon aria-hidden="true" strokeWidth={1.25} />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    id={`${item.key}-remove`}
                    aria-label={t("remove", { n })}
                    onClick={() => remove(index)}
                  >
                    <Trash2Icon aria-hidden="true" strokeWidth={1.25} />
                  </Button>
                </div>
              ) : (
                <noscript>
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="flex flex-col gap-1 text-sm text-foreground">
                      {t("position")}
                      <input
                        type="number"
                        name={`photos[${index}].position`}
                        min={1}
                        max={MAX_PRODUCT_IMAGES}
                        defaultValue={item.position ?? String(n)}
                        className="min-h-11 w-20 rounded-sm border border-input bg-card px-3"
                      />
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        name={`photos[${index}].remove`}
                        defaultChecked={item.remove}
                        className="size-5 accent-primary"
                      />
                      {t("remove", { n })}
                    </label>
                  </div>
                </noscript>
              )}
            </li>
          );
        })}
      </ol>

      {hydrated ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${baseId}-add`} className="text-sm font-medium text-foreground">
            {t("add")}
          </label>
          <input
            ref={fileInputRef}
            id={`${baseId}-add`}
            type="file"
            accept={ACCEPTED_PHOTO_MIME_TYPES}
            multiple
            data-slot="photo-add"
            onChange={(event) => void addFiles(event.currentTarget.files)}
            className="text-sm text-foreground file:me-3 file:min-h-11 file:rounded-sm file:border file:border-border file:bg-card file:px-4 file:text-foreground"
          />
        </div>
      ) : (
        <noscript>
          <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-4">
            <label htmlFor="product-photo-file" className="text-sm font-medium text-foreground">
              {t("fileLabel")}
            </label>
            <input
              id="product-photo-file"
              type="file"
              name="photoFile"
              accept={ACCEPTED_PHOTO_MIME_TYPES}
              className="text-sm text-foreground"
            />
            <p className="text-sm text-muted-foreground">{t("noScriptSizeHint", { maxMb: MAX_NO_SCRIPT_PHOTO_MB })}</p>
            <div>
              <Button type="submit" variant="outline" name="intent" value="upload">
                {t("uploadOne")}
              </Button>
            </div>
          </div>
        </noscript>
      )}

      {uploadError ? (
        <p role="alert" data-slot="photo-upload-error" className="text-sm font-medium text-destructive">
          {uploadError}
        </p>
      ) : null}

      {uploads.length > 0 ? (
        <ul className="flex flex-col gap-1" data-slot="photo-uploads">
          {uploads.map((line) => (
            <li
              key={line.id}
              className={line.state === "error" ? "text-sm font-medium text-destructive" : "flex items-center gap-2 text-sm text-muted-foreground"}
            >
              {line.state === "uploading" ? (
                <LoaderCircleIcon aria-hidden="true" strokeWidth={1.25} className="size-4 animate-spin motion-reduce:animate-none" />
              ) : null}
              {line.message}
            </li>
          ))}
        </ul>
      ) : null}

      <p role="status" className="sr-only" data-slot="photo-status">
        {announcement}
      </p>
    </div>
  );
}
