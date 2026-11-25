"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { saveProductAction, type PhotoUploadError, type ProductActionData } from "@/app/[locale]/admin/products/actions";
import { ColorSwatch } from "@/components/catalog/color-swatch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { INITIAL_ADMIN_ACTION_STATE, type AdminActionState } from "@/lib/admin/action-state";
import { photoFilePath } from "@/lib/admin/photo-path";
import { MAX_PHOTO_MB, MIN_PHOTO_HEIGHT, MIN_PHOTO_WIDTH } from "@/lib/admin/photo-rules";
import type { ProductFormInput } from "@/lib/admin/product-input";
import {
  LIFESPAN_MAX_VALUE,
  LIFESPAN_MIN_VALUE,
  MAX_CARE_TIPS,
  MAX_PRODUCT_IMAGES,
  MIN_PRODUCT_IMAGES,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_MEANING_MAX,
  PRODUCT_NAME_MAX,
  SLUG_MIN_LENGTH,
} from "@/lib/catalog/catalog-limits";
import { COLOR_KEYS, type ColorKey } from "@/lib/catalog/colors";
import { LIFESPAN_UNITS, SCENT_LEVELS } from "@/lib/catalog/product-schema";
import { SLUG_MAX_LENGTH } from "@/lib/catalog/slug";
import { MAX_STOCK } from "@/lib/catalog/stock-rules";
import { AdminNotice } from "./admin-notice";
import { CareTipsFields } from "./care-tips-fields";
import { PhotoManager, type PhotoItemInput } from "./photo-manager";
import { parsePhotoChoice } from "@/lib/admin/photo-roles";
import { SlugField } from "./slug-field";
import { SubmitButton } from "./submit-button";
import { formatCount } from "@/lib/locale-format";

export type ProductFormOption = { id: string; name: string };

type ProductFormProps = {
  /** The values to start from: the saved product, or empty for a new one. */
  initial: ProductFormInput;
  productId?: string;
  savedSlug: string;
  /** Preview addresses of the product's existing images, by image id. */
  imagePaths: Readonly<Record<string, string>>;
  categories: readonly ProductFormOption[];
  occasions: readonly ProductFormOption[];
  currency: string;
  maxPrice: string;
  /**
   * Edit only: the product's stock when the page loaded. The edit form takes a signed change,
   * the add form a starting stock (specs/011-product-inventory FR-002, research R8).
   */
  currentStock?: number;
};

type State = AdminActionState<ProductActionData>;

/** The order focus goes through after a failed save (FR-009). */
const FIELD_ORDER = [
  "nameEn",
  "nameAr",
  "descriptionEn",
  "descriptionAr",
  "slug",
  "price",
  "stock",
  "stockChange",
  "categoryId",
  "occasionIds",
  "colors",
  "scentLevel",
  "meaningEn",
  "meaningAr",
  "careTipsEn",
  "careTipsAr",
  "lifespanMin",
  "lifespanMax",
  "lifespanUnit",
  "photos",
] as const;

const SELECT_CLASSES =
  "min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:border-primary aria-invalid:border-destructive";
const CHOICE_CLASSES =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 has-[:checked]:border-primary has-[:checked]:bg-secondary";

function fieldId(name: string): string {
  return `product-${name}`;
}

/** Focuses a field, or the first control inside a group. */
function focusField(name: string) {
  const element = document.getElementById(fieldId(name)) ?? document.getElementById(`${fieldId(name)}-0`);
  if (!element) return;
  const control =
    element.matches("input, select, textarea") || element.tabIndex >= 0
      ? element
      : element.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
  (control ?? element).focus();
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5 rounded-lg border border-border bg-card p-4 sm:p-6">
      <h2 id={id} className="font-display text-2xl text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function FieldError({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} className="text-sm font-medium text-destructive">
      {text}
    </p>
  );
}

/**
 * The add and edit product form (specs/008-admin-panel FR-008, FR-009, FR-013, US3, US4,
 * contracts/ui-admin.md). Works without JavaScript; with it, the slug follows the English name,
 * care tips grow on demand and photos upload one at a time. After a failed save every typed
 * value comes back and focus moves to the first invalid field.
 */
export function ProductForm({
  initial,
  productId,
  savedSlug,
  imagePaths,
  categories,
  occasions,
  currency,
  maxPrice,
  currentStock,
}: ProductFormProps) {
  const t = useTranslations("admin.products");
  const tErrors = useTranslations("admin.errors");
  const tPhotos = useTranslations("admin.photos");
  const tCommon = useTranslations("admin.common");
  const tScent = useTranslations("flowerInfo.scent");
  const tColors = useTranslations("catalog.colors");
  const locale = useLocale();
  const format = useFormatter();
  const [state, formAction] = useActionState<State, FormData>(saveProductAction, INITIAL_ADMIN_ACTION_STATE);
  const noticeRef = useRef<HTMLDivElement>(null);
  const values = state.data?.form ?? initial;
  const fieldErrors = state.fieldErrors ?? {};
  const [englishName, setEnglishName] = useState(values.nameEn);

  useEffect(() => {
    if (state.status === "idle") return;
    const first = FIELD_ORDER.find((field) => fieldErrors[field]);
    const firstPhoto = Object.keys(fieldErrors).find((key) => key.startsWith("photos."));
    if (state.status === "invalid" && first) focusField(first);
    else if (state.status === "invalid" && firstPhoto) focusField(firstPhoto.replace(/\./g, "-"));
    else noticeRef.current?.focus();
    // Run once per answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nonce]);

  function errorText(field: string): string | null {
    const key = fieldErrors[field];
    switch (key) {
      case undefined:
        return null;
      case "slugFormat":
        return tErrors("slugFormat", { min: SLUG_MIN_LENGTH, max: SLUG_MAX_LENGTH });
      case "careTipsTooMany":
        return tErrors("careTipsTooMany", { max: MAX_CARE_TIPS });
      case "lifespanRange":
        return tErrors("lifespanRange", { min: LIFESPAN_MIN_VALUE, max: LIFESPAN_MAX_VALUE });
      case "photoCount":
        return tErrors("photoCount", { min: MIN_PRODUCT_IMAGES, max: MAX_PRODUCT_IMAGES });
      case "stockInvalid":
        return tErrors("stockInvalid", { max: MAX_STOCK });
      case "stockChangeInvalid":
        return tErrors("stockChangeInvalid", { max: MAX_STOCK });
      case "stockOutOfRange":
        return tErrors("stockOutOfRange", { current: shownStock ?? 0, max: MAX_STOCK });
      case "required":
      case "tooLong":
      case "invalid":
      case "slugTaken":
      case "slugFromName":
      case "priceFormat":
      case "priceTooManyDecimals":
      case "priceZero":
      case "priceTooLarge":
      case "categoryRequired":
      case "colorsRequired":
      case "careTipsRequired":
      case "careTipsCount":
      case "lifespanFormat":
      case "lifespanOrder":
      case "photoAltRequired":
      case "photoSource":
      case "photoUnavailable":
      case "religiousOccasion":
        return tErrors(key);
      default:
        return tErrors("invalid");
    }
  }

  // A refused stock change brings back the stock at that moment (research R8).
  const shownStock = state.data?.currentStock ?? currentStock;

  const describedBy = (name: string, hintId?: string) =>
    [hintId, fieldErrors[name] ? `${fieldId(name)}-error` : null].filter(Boolean).join(" ") || undefined;

  function textField(
    name: "nameEn" | "nameAr" | "descriptionEn" | "descriptionAr" | "meaningEn" | "meaningAr",
    options: { multiline?: boolean; max: number; hint: string },
  ) {
    const lang = name.endsWith("Ar") ? "ar" : "en";
    const id = fieldId(name);
    const common = {
      id,
      name,
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      defaultValue: values[name],
      maxLength: options.max * 2,
      "aria-invalid": fieldErrors[name] ? true : undefined,
      "aria-describedby": describedBy(name, `${id}-hint`),
    } as const;
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {t(`form.fields.${name}`)}
        </label>
        {options.multiline ? (
          <Textarea rows={name.startsWith("description") ? 6 : 3} {...common} />
        ) : (
          <Input
            {...common}
            onChange={name === "nameEn" ? (event) => setEnglishName(event.target.value) : undefined}
          />
        )}
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {options.hint}
        </p>
        <FieldError id={`${id}-error`} text={errorText(name)} />
      </div>
    );
  }

  // After an error or a no-JavaScript upload the echoed main and hover choices win over the
  // stored hover flag (specs/010-product-extras R3).
  const mainChoice = parsePhotoChoice(values.mainPhoto);
  const hoverChoice = parsePhotoChoice(values.hoverPhoto);
  const photoItems: PhotoItemInput[] = values.photos.map((photo, index) => ({
    ...photo,
    previewUrl: photo.imageId ? (imagePaths[photo.imageId] ?? "") : photoFilePath(photo.fileId ?? ""),
    isMain: mainChoice === index,
    isHover: hoverChoice === null ? photo.isHover === true : hoverChoice === index,
  }));
  const altErrors = Object.fromEntries(
    Object.entries(fieldErrors)
      .filter(([key]) => key.startsWith("photos."))
      .map(([key]) => [key.slice("photos.".length), errorText(key) ?? ""]),
  );
  const photoErrorName = tPhotos("fileLabel");
  const photoError: PhotoUploadError | undefined = state.data?.photoError;
  const uploadError = photoError
    ? tPhotos(`errors.${photoError}`, {
        name: photoErrorName,
        maxMb: MAX_PHOTO_MB,
        minWidth: MIN_PHOTO_WIDTH,
        minHeight: MIN_PHOTO_HEIGHT,
        max: 40,
      })
    : null;
  const uploadNotice =
    state.status === "success" && state.data?.fileId ? tPhotos("uploaded", { name: photoErrorName }) : null;

  const notice = (() => {
    switch (state.status) {
      case "invalid":
        return photoError && Object.keys(fieldErrors).length === 0 ? null : { tone: "error" as const, text: tCommon("fixErrors") };
      case "stale":
        return { tone: "error" as const, text: t("stale"), reload: true };
      case "deleted":
        return { tone: "error" as const, text: t("gone") };
      case "forbidden":
        return { tone: "error" as const, text: tCommon("forbidden") };
      case "error":
        return { tone: "error" as const, text: tCommon("genericError") };
      default:
        return null;
    }
  })();

  // A remount on every answer re-applies the echoed values (React resets a form after an action).
  const formKey = state.nonce ?? "initial";

  return (
    <form key={formKey} action={formAction} noValidate data-slot="product-form" className="flex flex-col gap-6">
      {/* The default button for Enter, so Enter saves instead of the no-JS photo upload. */}
      <button type="submit" name="intent" value="save" tabIndex={-1} aria-hidden="true" className="sr-only">
        {productId ? t("form.save") : t("form.create")}
      </button>
      <input type="hidden" name="locale" value={locale} />
      {productId ? <input type="hidden" name="productId" value={productId} /> : null}
      {values.version ? <input type="hidden" name="version" value={values.version} /> : null}

      {notice ? (
        <AdminNotice ref={noticeRef} tone={notice.tone}>
          <span className="flex flex-col gap-2">
            <span>{notice.text}</span>
            {"reload" in notice && productId ? (
              <a href={`/${locale}/admin/products/${productId}`} className="font-medium underline underline-offset-4">
                {tCommon("reload")}
              </a>
            ) : null}
          </span>
        </AdminNotice>
      ) : null}

      <Section id="product-section-names" title={t("form.sections.names")}>
        <div className="grid gap-5 md:grid-cols-2">
          {textField("nameEn", { max: PRODUCT_NAME_MAX, hint: t("form.hints.names", { max: PRODUCT_NAME_MAX }) })}
          {textField("nameAr", { max: PRODUCT_NAME_MAX, hint: t("form.hints.names", { max: PRODUCT_NAME_MAX }) })}
          {textField("descriptionEn", {
            multiline: true,
            max: PRODUCT_DESCRIPTION_MAX,
            hint: t("form.hints.description", { max: PRODUCT_DESCRIPTION_MAX }),
          })}
          {textField("descriptionAr", {
            multiline: true,
            max: PRODUCT_DESCRIPTION_MAX,
            hint: t("form.hints.description", { max: PRODUCT_DESCRIPTION_MAX }),
          })}
        </div>
      </Section>

      <Section id="product-section-address" title={t("form.sections.address")}>
        <SlugField
          id={fieldId("slug")}
          defaultValue={values.slug}
          savedSlug={savedSlug}
          englishName={englishName}
          error={errorText("slug")}
          errorId={`${fieldId("slug")}-error`}
        />
      </Section>

      <Section id="product-section-price" title={t("form.sections.priceCategory")}>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={fieldId("price")} className="text-sm font-medium text-foreground">
              {t("form.fields.price", { currency })}
            </label>
            <Input
              id={fieldId("price")}
              name="price"
              dir="ltr"
              inputMode="decimal"
              autoComplete="off"
              defaultValue={values.price}
              maxLength={20}
              className="text-start"
              aria-invalid={fieldErrors.price ? true : undefined}
              aria-describedby={describedBy("price", `${fieldId("price")}-hint`)}
            />
            <p id={`${fieldId("price")}-hint`} className="text-sm text-muted-foreground">
              {t("form.hints.price", { max: maxPrice, currency })}
            </p>
            <FieldError id={`${fieldId("price")}-error`} text={errorText("price")} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={fieldId("categoryId")} className="text-sm font-medium text-foreground">
              {t("form.fields.category")}
            </label>
            <select
              id={fieldId("categoryId")}
              name="categoryId"
              defaultValue={values.categoryId}
              className={SELECT_CLASSES}
              aria-invalid={fieldErrors.categoryId ? true : undefined}
              aria-describedby={describedBy("categoryId")}
            >
              <option value="">{t("form.fields.chooseCategory")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <FieldError id={`${fieldId("categoryId")}-error`} text={errorText("categoryId")} />
          </div>
        </div>
        {productId === undefined ? (
          <div className="flex flex-col gap-2 md:max-w-xs">
            <label htmlFor={fieldId("stock")} className="text-sm font-medium text-foreground">
              {t("stock.startLabel")}
            </label>
            <Input
              id={fieldId("stock")}
              name="stock"
              dir="ltr"
              inputMode="numeric"
              autoComplete="off"
              required
              defaultValue={values.stock ?? ""}
              maxLength={8}
              className="text-start"
              aria-invalid={fieldErrors.stock ? true : undefined}
              aria-describedby={describedBy("stock", `${fieldId("stock")}-hint`)}
            />
            <p id={`${fieldId("stock")}-hint`} className="text-sm text-muted-foreground">
              {t("stock.startHint", { max: MAX_STOCK })}
            </p>
            <FieldError id={`${fieldId("stock")}-error`} text={errorText("stock")} />
          </div>
        ) : (
          <div className="flex flex-col gap-2 md:max-w-xs">
            <p className="text-sm text-foreground" data-slot="current-stock">
              {t("stock.current", { count: shownStock ?? 0 })}
            </p>
            <label htmlFor={fieldId("stockChange")} className="text-sm font-medium text-foreground">
              {t("stock.changeLabel")}
            </label>
            <Input
              id={fieldId("stockChange")}
              name="stockChange"
              dir="ltr"
              inputMode="text"
              autoComplete="off"
              defaultValue={values.stockChange ?? ""}
              maxLength={8}
              className="text-start"
              aria-invalid={fieldErrors.stockChange ? true : undefined}
              aria-describedby={describedBy("stockChange", `${fieldId("stockChange")}-hint`)}
            />
            <p id={`${fieldId("stockChange")}-hint`} className="text-sm text-muted-foreground">
              {t("stock.changeHint", { example: formatCount(format, 12) })}
            </p>
            <FieldError id={`${fieldId("stockChange")}-error`} text={errorText("stockChange")} />
          </div>
        )}
      </Section>

      <Section id="product-section-occasions" title={t("form.sections.occasionsColors")}>
        <fieldset
          id={fieldId("occasionIds")}
          className="flex flex-col gap-2"
          aria-describedby={describedBy("occasionIds", `${fieldId("occasionIds")}-hint`)}
        >
          <legend className="mb-1 text-sm font-medium text-foreground">{t("form.fields.occasions")}</legend>
          <p id={`${fieldId("occasionIds")}-hint`} className="text-sm text-muted-foreground">
            {t("form.hints.occasions")}
          </p>
          <div className="flex flex-wrap gap-2">
            {occasions.map((occasion) => (
              <label key={occasion.id} className={CHOICE_CLASSES}>
                <input
                  type="checkbox"
                  name="occasionIds"
                  value={occasion.id}
                  defaultChecked={values.occasionIds.includes(occasion.id)}
                  className="size-4 accent-primary"
                />
                {occasion.name}
              </label>
            ))}
          </div>
          <FieldError id={`${fieldId("occasionIds")}-error`} text={errorText("occasionIds")} />
        </fieldset>
        <fieldset
          id={fieldId("colors")}
          className="flex flex-col gap-2"
          aria-describedby={describedBy("colors", `${fieldId("colors")}-hint`)}
        >
          <legend className="mb-1 text-sm font-medium text-foreground">{t("form.fields.colors")}</legend>
          <p id={`${fieldId("colors")}-hint`} className="text-sm text-muted-foreground">
            {t("form.hints.colors")}
          </p>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((color: ColorKey) => (
              <label key={color} className={CHOICE_CLASSES}>
                <input
                  type="checkbox"
                  name="colors"
                  value={color}
                  defaultChecked={values.colors.includes(color)}
                  className="size-4 accent-primary"
                />
                <ColorSwatch color={color} />
                {tColors(color)}
              </label>
            ))}
          </div>
          <FieldError id={`${fieldId("colors")}-error`} text={errorText("colors")} />
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 text-foreground">
          <input type="checkbox" name="featured" defaultChecked={values.featured} className="size-5 accent-primary" />
          {t("form.fields.featured")}
        </label>
      </Section>

      <Section id="product-section-flower" title={t("form.sections.flowerInfo")}>
        <fieldset id={fieldId("scentLevel")} className="flex flex-col gap-2" aria-describedby={describedBy("scentLevel")}>
          <legend className="mb-1 text-sm font-medium text-foreground">{t("form.fields.scentLevel")}</legend>
          <div className="flex flex-wrap gap-2">
            {SCENT_LEVELS.map((level) => (
              <label key={level} className={CHOICE_CLASSES}>
                <input
                  type="radio"
                  name="scentLevel"
                  value={level}
                  defaultChecked={values.scentLevel === level}
                  className="size-4 accent-primary"
                />
                {tScent(level.toLowerCase() as Lowercase<typeof level>)}
              </label>
            ))}
          </div>
          <FieldError id={`${fieldId("scentLevel")}-error`} text={errorText("scentLevel")} />
        </fieldset>
        <div className="grid gap-5 md:grid-cols-2">
          {textField("meaningEn", {
            multiline: true,
            max: PRODUCT_MEANING_MAX,
            hint: t("form.hints.meaning", { max: PRODUCT_MEANING_MAX }),
          })}
          {textField("meaningAr", {
            multiline: true,
            max: PRODUCT_MEANING_MAX,
            hint: t("form.hints.meaning", { max: PRODUCT_MEANING_MAX }),
          })}
        </div>
        <CareTipsFields
          en={values.careTipsEn}
          ar={values.careTipsAr}
          errorEn={errorText("careTipsEn")}
          errorAr={errorText("careTipsAr")}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium text-foreground">{t("form.fields.lifespan")}</legend>
          <p id="product-lifespan-hint" className="text-sm text-muted-foreground">
            {t("form.hints.lifespan", { min: LIFESPAN_MIN_VALUE, max: LIFESPAN_MAX_VALUE })}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(["lifespanMin", "lifespanMax"] as const).map((name) => (
              <div key={name} className="flex flex-col gap-1">
                <label htmlFor={fieldId(name)} className="text-sm text-foreground">
                  {t(`form.fields.${name}`)}
                </label>
                <Input
                  id={fieldId(name)}
                  name={name}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="off"
                  defaultValue={values[name]}
                  maxLength={6}
                  className="text-start"
                  aria-invalid={fieldErrors[name] ? true : undefined}
                  aria-describedby={describedBy(name, "product-lifespan-hint")}
                />
              </div>
            ))}
            <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
              <label htmlFor={fieldId("lifespanUnit")} className="text-sm text-foreground">
                {t("form.fields.lifespanUnit")}
              </label>
              <select
                id={fieldId("lifespanUnit")}
                name="lifespanUnit"
                defaultValue={values.lifespanUnit}
                className={SELECT_CLASSES}
                aria-invalid={fieldErrors.lifespanUnit ? true : undefined}
              >
                {LIFESPAN_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {t(`form.units.${unit.toLowerCase() as Lowercase<typeof unit>}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <FieldError id={`${fieldId("lifespanMin")}-error`} text={errorText("lifespanMin")} />
          <FieldError id={`${fieldId("lifespanMax")}-error`} text={errorText("lifespanMax")} />
          <FieldError id={`${fieldId("lifespanUnit")}-error`} text={errorText("lifespanUnit")} />
        </fieldset>
      </Section>

      <Section id="product-section-photos" title={t("form.sections.photos")}>
        <PhotoManager
          initial={photoItems}
          productId={productId}
          listError={errorText("photos")}
          altErrors={altErrors}
          uploadError={uploadError}
          uploadNotice={uploadNotice}
        />
      </Section>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton name="intent" value="save" pendingLabel={tCommon("saving")}>
          {productId ? t("form.save") : t("form.create")}
        </SubmitButton>
        <Button asChild variant="outline">
          <Link href="/admin/products">{tCommon("cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
