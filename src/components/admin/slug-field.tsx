"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { slugify } from "@/lib/admin/slugify";
import { SLUG_MIN_LENGTH } from "@/lib/catalog/catalog-limits";
import { SLUG_MAX_LENGTH } from "@/lib/catalog/slug";
import { useHydrated } from "./use-hydrated";

type SlugFieldProps = {
  id: string;
  defaultValue: string;
  /** The slug saved in the database; empty for a new product. */
  savedSlug: string;
  /** The English name as typed, for the suggestion. */
  englishName: string;
  error: string | null;
  errorId: string;
};

/**
 * The product's web address (specs/008-admin-panel FR-008, research R9). While the admin hasn't
 * typed in it, it follows the English name. Changing a saved address shows a warning, because
 * links to the old one stop working. Without JavaScript, the hint explains both.
 */
export function SlugField({ id, defaultValue, savedSlug, englishName, error, errorId }: SlugFieldProps) {
  const t = useTranslations("admin.products.form");
  const hydrated = useHydrated();
  const [typed, setTyped] = useState<string | null>(defaultValue === "" ? null : defaultValue);
  const value = typed ?? slugify(englishName);
  const changed = savedSlug !== "" && value !== savedSlug;
  const hintId = `${id}-hint`;
  const warningId = `${id}-warning`;
  const describedBy = [hintId, changed ? warningId : null, error ? errorId : null].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {t("fields.slug")}
      </label>
      <Input
        id={id}
        name="slug"
        dir="ltr"
        lang="en"
        value={value}
        onChange={(event) => setTyped(event.target.value)}
        maxLength={SLUG_MAX_LENGTH}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="text-start"
      />
      <p id={hintId} className="text-sm text-muted-foreground">
        {t("hints.slug", { min: SLUG_MIN_LENGTH, max: SLUG_MAX_LENGTH })}
        {hydrated ? null : <span className="block">{t("slugNoScriptHint")}</span>}
      </p>
      {changed ? (
        <p id={warningId} data-slot="slug-change-warning" className="text-sm font-medium text-warning">
          {t("slugChangeWarning")}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
