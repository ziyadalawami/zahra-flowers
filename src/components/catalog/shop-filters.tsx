"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { ColorSwatch } from "@/components/catalog/color-swatch";
import { useShopTransition } from "@/components/catalog/shop-results-shell";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { COLOR_KEYS, type ColorKey } from "@/lib/catalog/colors";
import type { OccasionSlug } from "@/lib/catalog/occasions";
import { PRICE_INPUT_MAX_LENGTH } from "@/lib/catalog/price-input";
import { parseShopQuery, toQueryString, type ShopQuery } from "@/lib/catalog/shop-query";
import { DEFAULT_SORT } from "@/lib/catalog/shop-sort";
import { cn } from "@/lib/utils";

export type FilterOccasion = { slug: OccasionSlug; name: string };

type ShopFiltersProps = {
  query: ShopQuery;
  occasions: readonly FilterOccasion[];
  currency: string;
  /** `/shop` or `/shop/{category}`: the form's action. */
  basePath: string;
  /**
   * `instant`: each change updates the results (desktop). `draft`: changes are only reported
   * through `onDraftChange`, and submitting calls `onApply` (the phone sheet).
   */
  mode: "instant" | "draft";
  /** Prefix for element ids, unique per rendered form. */
  idPrefix: string;
  onDraftChange?: (draft: ShopQuery) => void;
  onApply?: (draft: ShopQuery) => void;
  /** Id of the form, so a button outside it (the sheet footer) can submit it. */
  formId?: string;
  className?: string;
};

type FormState = { occasions: OccasionSlug[]; colors: ColorKey[]; min: string; max: string };

function stateFrom(query: ShopQuery): FormState {
  return {
    occasions: query.occasions,
    colors: query.colors,
    min: query.problems.min ? query.invalidInput.min : query.minMajor === null ? "" : String(query.minMajor),
    max: query.problems.max ? query.invalidInput.max : query.maxMajor === null ? "" : String(query.maxMajor),
  };
}

/**
 * The query the form describes, parsed exactly like the address (one source of truth). The
 * search and the sort come from the page, not the form (specs/010-product-extras research R11).
 */
function queryFrom(state: FormState, page: ShopQuery): ShopQuery {
  const params = new URLSearchParams();
  if (page.qDisplay) params.set("q", page.qDisplay);
  for (const occasion of state.occasions) params.append("occasion", occasion);
  for (const color of state.colors) params.append("color", color);
  if (state.min.trim()) params.set("min", state.min);
  if (state.max.trim()) params.set("max", state.max);
  if (page.sort !== DEFAULT_SORT) params.set("sort", page.sort);
  return parseShopQuery(params);
}

function toggle<T>(list: readonly T[], value: T, on: boolean): T[] {
  return on ? [...list.filter((item) => item !== value), value] : list.filter((item) => item !== value);
}

const subscribeNothing = () => () => {};

const FIELDSET_CLASSES = "flex flex-col gap-1 border-t border-border pt-4 first:border-t-0 first:pt-0";
const LEGEND_CLASSES = "label-caps mb-2 text-foreground";
const OPTION_CLASSES =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-1 text-base text-foreground transition-colors duration-150 hover:text-primary";
const CHECKBOX_CLASSES = "size-5 shrink-0 cursor-pointer accent-primary";

/**
 * The shop's occasion, color and price filters (specs/005-shop-discovery FR-016 to FR-028,
 * research R5–R7, contracts/ui-discovery.md `ShopFilters`). A real GET form with native
 * controls, so it works before JavaScript: the "Apply" button submits it. After hydration, in
 * `instant` mode each change navigates straight away (price fields on Enter or when leaving
 * the field) and "Apply" is hidden.
 */
export function ShopFilters({
  query,
  occasions,
  currency,
  basePath,
  mode,
  idPrefix,
  onDraftChange,
  onApply,
  formId,
  className,
}: ShopFiltersProps) {
  const t = useTranslations("filters");
  const tColors = useTranslations("catalog.colors");
  const router = useRouter();
  const shared = useShopTransition();
  const [, startLocalTransition] = useTransition();
  const startTransition = shared?.startShopTransition ?? startLocalTransition;
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);

  // Follow the address: when the query changes (a chip removed, Back pressed), reset the form.
  const queryKey = `${toQueryString(query)}|${query.invalidInput.min}|${query.invalidInput.max}`;
  const [state, setState] = useState<FormState>(() => stateFrom(query));
  const [stateKey, setStateKey] = useState(queryKey);
  if (stateKey !== queryKey) {
    setStateKey(queryKey);
    setState(stateFrom(query));
  }

  function navigate(next: FormState) {
    const nextQuery = queryFrom(next, query);
    startTransition(() => {
      router.push(`${basePath}${toQueryString(nextQuery)}`, { scroll: false });
    });
  }

  function update(next: FormState, commit: boolean) {
    setState(next);
    if (mode === "draft") {
      onDraftChange?.(queryFrom(next, query));
    } else if (commit && hydrated) {
      navigate(next);
    }
  }

  function handlePriceChange(end: "min" | "max") {
    return (event: ChangeEvent<HTMLInputElement>) => {
      update({ ...state, [end]: event.target.value }, false);
    };
  }

  function commitPrice() {
    if (mode !== "instant") return;
    const current = stateFrom(query);
    if (current.min !== state.min || current.max !== state.max) {
      navigate(state);
    }
  }

  function handlePriceKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && mode === "instant") {
      event.preventDefault();
      commitPrice();
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Without JavaScript the browser submits the form itself; this runs only after hydration.
    event.preventDefault();
    if (mode === "draft") {
      onApply?.(queryFrom(state, query));
    } else {
      navigate(state);
    }
  }

  const minInvalid = query.problems.min && state.min === query.invalidInput.min;
  const maxInvalid = query.problems.max && state.max === query.invalidInput.max;
  const hintId = `${idPrefix}-price-hint`;
  const errorId = `${idPrefix}-price-error`;

  return (
    <form
      id={formId}
      action={basePath}
      method="get"
      onSubmit={handleSubmit}
      data-slot="shop-filters"
      className={cn("flex flex-col gap-5", className)}
    >
      {query.qDisplay ? <input type="hidden" name="q" value={query.qDisplay} /> : null}
      {query.sort !== DEFAULT_SORT ? <input type="hidden" name="sort" value={query.sort} /> : null}

      <fieldset className={FIELDSET_CLASSES}>
        <legend className={LEGEND_CLASSES}>{t("occasion")}</legend>
        {occasions.map((occasion) => {
          const id = `${idPrefix}-occasion-${occasion.slug}`;
          return (
            <label key={occasion.slug} htmlFor={id} className={OPTION_CLASSES}>
              <input
                id={id}
                type="checkbox"
                name="occasion"
                value={occasion.slug}
                checked={state.occasions.includes(occasion.slug)}
                onChange={(event) =>
                  update({ ...state, occasions: toggle(state.occasions, occasion.slug, event.target.checked) }, true)
                }
                className={CHECKBOX_CLASSES}
              />
              <span>{occasion.name}</span>
            </label>
          );
        })}
      </fieldset>

      <fieldset className={FIELDSET_CLASSES}>
        <legend className={LEGEND_CLASSES}>{t("color")}</legend>
        {COLOR_KEYS.map((color) => {
          const id = `${idPrefix}-color-${color}`;
          return (
            <label key={color} htmlFor={id} className={OPTION_CLASSES}>
              <input
                id={id}
                type="checkbox"
                name="color"
                value={color}
                checked={state.colors.includes(color)}
                onChange={(event) =>
                  update({ ...state, colors: toggle(state.colors, color, event.target.checked) }, true)
                }
                className={CHECKBOX_CLASSES}
              />
              <ColorSwatch color={color} />
              <span>{tColors(color)}</span>
            </label>
          );
        })}
      </fieldset>

      <fieldset className={FIELDSET_CLASSES} aria-describedby={hintId}>
        <legend className={LEGEND_CLASSES}>{t("price")}</legend>
        <p id={hintId} className="mb-2 text-sm text-muted-foreground">
          {t("priceHint", { currency })}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(["min", "max"] as const).map((end) => {
            const id = `${idPrefix}-price-${end}`;
            const invalid = end === "min" ? minInvalid : maxInvalid;
            return (
              <div key={end} className="flex min-w-0 flex-col gap-1">
                <label htmlFor={id} className="text-sm text-foreground">
                  {end === "min" ? t("priceMin") : t("priceMax")}
                </label>
                <input
                  id={id}
                  name={end}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={PRICE_INPUT_MAX_LENGTH}
                  value={state[end]}
                  onChange={handlePriceChange(end)}
                  onBlur={commitPrice}
                  onKeyDown={handlePriceKeyDown}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
                  className="min-h-11 w-full min-w-0 rounded-sm border border-input bg-card px-3 text-base text-foreground tabular-nums transition-[border-color,box-shadow] duration-150 focus-visible:border-primary aria-invalid:border-destructive"
                />
              </div>
            );
          })}
        </div>
        {minInvalid || maxInvalid ? (
          <p id={errorId} className="mt-1 text-sm text-destructive" data-slot="price-error">
            {t("priceInvalid")}
          </p>
        ) : null}
      </fieldset>

      <Button
        type="submit"
        variant="outline"
        data-slot="filters-apply"
        className={cn(mode === "instant" && hydrated && "hidden", mode === "draft" && "hidden")}
      >
        {t("apply")}
      </Button>
    </form>
  );
}
