"use client";

import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useLocale } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { getDirection } from "@/i18n/locale-config";
import type { AppLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/*
 * shadcn/ui Carousel (Embla), adapted for this project (specs/003-design-system research R3):
 * - no hardcoded text: arrow labels and role descriptions come from the caller (translated);
 * - Embla's `direction` follows the page locale, so dragging and looping mirror in RTL;
 * - ArrowLeft/ArrowRight follow the reading direction (in RTL, ArrowLeft goes forward);
 * - horizontal only (the store has no vertical carousels).
 */

type CarouselApi = UseEmblaCarouselType[1];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;
type CarouselOptions = UseCarouselParameters[0];
type CarouselPlugin = UseCarouselParameters[1];

type CarouselProps = {
  opts?: CarouselOptions;
  plugins?: CarouselPlugin;
  setApi?: (api: CarouselApi) => void;
  /** Translated word for "carousel", announced by screen readers. */
  roleDescription?: string;
};

type CarouselContextValue = {
  carouselRef: UseEmblaCarouselType[0];
  api: CarouselApi;
  scrollPrev: () => void;
  scrollNext: () => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
};

const CarouselContext = createContext<CarouselContextValue | null>(null);

function useCarousel(): CarouselContextValue {
  const context = useContext(CarouselContext);
  if (!context) {
    throw new Error("useCarousel must be used within a <Carousel />");
  }
  return context;
}

function Carousel({
  opts,
  setApi,
  plugins,
  roleDescription,
  className,
  children,
  ...props
}: ComponentProps<"div"> & CarouselProps) {
  const direction = getDirection(useLocale() as AppLocale);
  const [carouselRef, api] = useEmblaCarousel({ ...opts, axis: "x", direction }, plugins);
  // Read Embla's state as an external store: re-render on `select` and `reInit`.
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!api) return () => {};
      api.on("select", onChange);
      api.on("reInit", onChange);
      return () => {
        api.off("select", onChange);
        api.off("reInit", onChange);
      };
    },
    [api],
  );
  const canScrollPrev = useSyncExternalStore(
    subscribe,
    () => api?.canScrollPrev() ?? false,
    () => false,
  );
  const canScrollNext = useSyncExternalStore(
    subscribe,
    () => api?.canScrollNext() ?? false,
    () => false,
  );

  const scrollPrev = useCallback(() => api?.scrollPrev(), [api]);
  const scrollNext = useCallback(() => api?.scrollNext(), [api]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      // Leave arrow keys alone inside text fields.
      if ((event.target as HTMLElement).closest("input, textarea, select")) return;
      event.preventDefault();
      const towardsEnd = event.key === (direction === "rtl" ? "ArrowLeft" : "ArrowRight");
      if (towardsEnd) scrollNext();
      else scrollPrev();
    },
    [direction, scrollPrev, scrollNext],
  );

  useEffect(() => {
    if (api && setApi) setApi(api);
  }, [api, setApi]);

  return (
    <CarouselContext.Provider
      value={{ carouselRef, api, scrollPrev, scrollNext, canScrollPrev, canScrollNext }}
    >
      <div
        onKeyDownCapture={handleKeyDown}
        className={cn("relative", className)}
        role="region"
        aria-roledescription={roleDescription}
        data-slot="carousel"
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

function CarouselContent({ className, ...props }: ComponentProps<"div">) {
  const { carouselRef } = useCarousel();
  return (
    <div ref={carouselRef} className="h-full overflow-hidden" data-slot="carousel-content">
      <div className={cn("flex h-full touch-pan-y", className)} {...props} />
    </div>
  );
}

type CarouselItemProps = ComponentProps<"div"> & {
  /** Translated word for "slide", announced by screen readers. */
  roleDescription?: string;
};

function CarouselItem({ className, roleDescription, ...props }: CarouselItemProps) {
  return (
    <div
      role="group"
      aria-roledescription={roleDescription}
      data-slot="carousel-item"
      className={cn("min-w-0 shrink-0 grow-0 basis-full", className)}
      {...props}
    />
  );
}

type CarouselArrowProps = ComponentProps<typeof Button> & {
  /** Translated accessible name, e.g. "Previous slide". */
  label: string;
};

/** Sits on the inline-start side; its chevron points backwards in both directions. */
function CarouselPrevious({
  className,
  variant = "outline",
  size = "icon",
  label,
  ...props
}: CarouselArrowProps) {
  const { scrollPrev, canScrollPrev } = useCarousel();
  return (
    <Button
      type="button"
      data-slot="carousel-previous"
      variant={variant}
      size={size}
      aria-label={label}
      className={cn("absolute inset-y-0 start-2 my-auto touch-manipulation", className)}
      disabled={!canScrollPrev}
      onClick={scrollPrev}
      {...props}
    >
      <ChevronLeftIcon aria-hidden="true" className="size-5 rtl:-scale-x-100" />
    </Button>
  );
}

/** Sits on the inline-end side; its chevron points forwards in both directions. */
function CarouselNext({
  className,
  variant = "outline",
  size = "icon",
  label,
  ...props
}: CarouselArrowProps) {
  const { scrollNext, canScrollNext } = useCarousel();
  return (
    <Button
      type="button"
      data-slot="carousel-next"
      variant={variant}
      size={size}
      aria-label={label}
      className={cn("absolute inset-y-0 end-2 my-auto touch-manipulation", className)}
      disabled={!canScrollNext}
      onClick={scrollNext}
      {...props}
    >
      <ChevronRightIcon aria-hidden="true" className="size-5 rtl:-scale-x-100" />
    </Button>
  );
}

export {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  useCarousel,
};
