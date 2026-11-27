"use client";

import Autoplay from "embla-carousel-autoplay";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { TwinWord } from "@/components/brand/twin-word";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { HERO_AUTOPLAY_DELAY_MS, HERO_SLIDES } from "@/lib/hero-slides";
import { cn } from "@/lib/utils";

/** Round, frosted arrows side by side at the bottom end of the frame (redesign 2026-11-25). */
const ARROW_CLASSES =
  "static hidden size-12 rounded-full border border-white/40 bg-white/10 text-white shadow-none backdrop-blur-md transition-colors duration-200 hover:border-white hover:bg-white hover:text-foreground sm:inline-flex [&_svg]:size-5 [&_svg]:stroke-[1.25]";

/**
 * Photos after the first wait this long (or for the first interaction) before loading, so they
 * don't compete with the first photo and with the visitor's next navigation (SC-002, SC-004).
 */
const REST_OF_PHOTOS_DELAY_MS = 2000;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    // On the server, assume reduced motion: nothing moves until the browser says it may.
    () => true,
  );
}

/** "auto" follows the motion preference; using any control stops the slideshow for good. */
type PlayChoice = "auto" | "paused";

/**
 * Home hero: studio photos in a rounded frame inset from the screen's edges (specs/003-design-system
 * US1, FR-011–FR-017, contracts/ui-design-system.md "Home hero"; redesign 2026-11-25: the words sit
 * at the frame's foot on the reading-start side and rise in once on load, with the slide count,
 * one line per slide and round arrows along the foot). Arrows, dots, swipe/drag, and arrow keys change
 * slides and mirror in RTL. Autoplay is slow and shows no timer or progress line. It keeps
 * playing under the pointer (design polish 2026-11-19: the hero is large, so pausing on hover
 * kept it still most of the time), pauses while keyboard focus is inside, stops for good once
 * the visitor drags or uses a control (arrows, dots, swipe), and never starts by itself when
 * reduced motion is requested. There is no separate play/pause button (design polish
 * 2026-11-18).
 * Every slide carries its own text, which travels with its photo;
 * the first slide's heading is the page's h1. Slides that are not showing are inert, so their
 * buttons can't take focus. The first slide renders on the server.
 * Brand round 2026-11-27: the store's name in the other script, large and faint, stands above
 * each heading in place of the old eyebrow (`twin`, read on the server from the other locale).
 */
export function HeroSlider({ twin }: { twin: { text: string; locale: AppLocale } }) {
  const t = useTranslations("home.hero");
  const prefersReducedMotion = usePrefersReducedMotion();
  const [api, setApi] = useState<CarouselApi>();
  const [autoplay] = useState(() =>
    Autoplay({
      delay: HERO_AUTOPLAY_DELAY_MS,
      playOnInit: false,
      // Focus is handled below so it pauses instead of stopping for good; hover doesn't pause.
      stopOnInteraction: true,
      stopOnMouseEnter: false,
      stopOnFocusIn: false,
    }),
  );
  const [choice, setChoice] = useState<PlayChoice>("auto");
  const [hasFocusInside, setHasFocusInside] = useState(false);
  const [canLoadAllPhotos, setCanLoadAllPhotos] = useState(false);

  const total = HERO_SLIDES.length;
  const hasControls = total > 1;
  const isPaused = choice === "paused" || prefersReducedMotion;
  const shouldPlay = hasControls && !isPaused && !hasFocusInside;

  const subscribeSelect = useCallback(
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
  const selectedIndex = useSyncExternalStore(
    subscribeSelect,
    () => api?.selectedScrollSnap() ?? 0,
    () => 0,
  );

  // A drag counts as an interaction: Embla's autoplay stops itself; remember that choice.
  useEffect(() => {
    if (!api) return;
    const onPointerDown = () => {
      setChoice("paused");
      setCanLoadAllPhotos(true);
    };
    api.on("pointerDown", onPointerDown);
    return () => {
      api.off("pointerDown", onPointerDown);
    };
  }, [api]);

  // Load the other photos once the page has settled.
  useEffect(() => {
    if (!api) return;
    const timer = setTimeout(
      () => setCanLoadAllPhotos(true),
      REST_OF_PHOTOS_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [api]);

  // Keep Embla's autoplay in step with what the visitor wants.
  useEffect(() => {
    if (!api) return;
    if (shouldPlay) autoplay.play();
    else autoplay.stop();
  }, [api, autoplay, shouldPlay]);

  /** Moves to a slide; instant when reduced motion is requested. Counts as an interaction. */
  const goTo = useCallback(
    (index: number) => {
      if (!api) return;
      setChoice("paused");
      setCanLoadAllPhotos(true);
      api.scrollTo((index + total) % total, prefersReducedMotion);
    },
    [api, prefersReducedMotion, total],
  );

  const positionText = (index: number) =>
    // Western digits in both locales, as elsewhere on the site.
    t("slidePosition", { current: String(index + 1), total: String(total) });

  return (
    <section
      data-slot="hero-slider"
      aria-labelledby="hero-heading"
      data-ready={api ? "true" : undefined}
      className="relative bg-background"
      onFocus={() => setHasFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHasFocusInside(false);
        }
      }}
    >
      {/* The photos run edge to edge, straight under the header. */}
      <div className="relative isolate h-[calc(100svh-4rem)] max-h-[60rem] min-h-[34rem] overflow-hidden bg-foreground">
        <Carousel
          setApi={setApi}
          plugins={[autoplay]}
          // A brisk glide: quick enough to feel light, slow enough to follow.
          opts={{ loop: true, duration: 22 }}
          aria-label={t("label")}
          roleDescription={t("roleCarousel")}
          className="h-full"
        >
          <CarouselContent>
            {HERO_SLIDES.map((slide, index) => {
              const Heading = index === 0 ? "h1" : "h2";
              return (
                <CarouselItem
                  key={slide.id}
                  roleDescription={t("roleSlide")}
                  aria-label={positionText(index)}
                  inert={index !== selectedIndex}
                  className="relative h-full overflow-hidden"
                >
                  {index > 0 && !canLoadAllPhotos ? (
                    // Until then, the photo's tiny preview stands in for it (stretched, it reads as
                    // a soft blur; a CSS blur filter here would be costly to paint).
                    <div
                      role="img"
                      aria-label={t(`slides.${slide.id}.alt`)}
                      className="absolute inset-0 bg-cover bg-center"
                      style={{ backgroundImage: `url(${slide.image.blurDataURL})` }}
                    />
                  ) : (
                    <Image
                      src={slide.image}
                      alt={t(`slides.${slide.id}.alt`)}
                      fill
                      // Below 768px the frame is taller than the photo is wide, so object-cover shows
                      // only a middle slice: ask for a source wide enough for that slice to stay sharp.
                      sizes="(max-width: 767px) 360vw, 100vw"
                      // An image mode, not placeholder text (the lint rule only means the latter).
                      placeholder={"blur"}
                      preload={index === 0}
                      draggable={false}
                      className={cn("object-cover select-none", index === 0 && "hero-photo-enter")}
                    />
                  )}
                  {/* A soft shade rising from the foot, so the words read on any photo. */}
                  <div aria-hidden="true" className="hero-shade absolute inset-0" />

                  {/* This slide's own text; it travels with its photo and rises in once on load. */}
                  <div className="absolute inset-x-0 bottom-0 px-6 pb-24 select-none sm:px-12 sm:pb-28 lg:px-16 lg:pb-32">
                    <div className="hero-enter flex max-w-2xl flex-col items-start text-start text-white">
                      <TwinWord
                        text={twin.text}
                        locale={twin.locale}
                        className="text-[5rem] whitespace-nowrap text-white/35 sm:text-[8rem] lg:text-[9rem] [&:lang(ar)]:text-[4.5rem] sm:[&:lang(ar)]:text-[7rem] lg:[&:lang(ar)]:text-[8.5rem]"
                      />
                      <Heading
                        id={index === 0 ? "hero-heading" : undefined}
                        className="relative -mt-[0.4em] text-[3rem] leading-[1.02] text-white sm:text-6xl lg:text-[4.75rem] [&:lang(ar)]:text-5xl [&:lang(ar)]:leading-[1.35] sm:[&:lang(ar)]:text-6xl lg:[&:lang(ar)]:text-7xl"
                      >
                        {t.rich(`slides.${slide.id}.heading`, { em: (chunks) => <em>{chunks}</em> })}
                      </Heading>
                      <p className="mt-5 max-w-md text-base leading-relaxed text-white/85 sm:text-lg">
                        {t(`slides.${slide.id}.body`)}
                      </p>
                      <Button
                        asChild
                        size="lg"
                        className="mt-8 bg-white text-foreground shadow-none hover:bg-secondary hover:text-secondary-foreground"
                      >
                        <Link href={slide.href} draggable={false}>
                          {t(`slides.${slide.id}.cta`)}
                        </Link>
                      </Button>
                    </div>
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>

          {hasControls ? (
            <div className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 px-4 pb-4 sm:px-12 sm:pb-8 lg:px-16">
              {/* The slide count and one fine line per photo; the current one is long and solid. */}
              <div className="flex items-center gap-2 text-white">
                <span aria-hidden="true" className="w-7 font-display text-xl tabular-nums">
                  {String(selectedIndex + 1).padStart(2, "0")}
                </span>
                <ol className="flex items-center">
                  {HERO_SLIDES.map((slide, index) => {
                    const isCurrent = index === selectedIndex;
                    return (
                      <li key={slide.id}>
                        <button
                          type="button"
                          aria-label={t("goToSlide", { number: String(index + 1) })}
                          aria-current={isCurrent ? "true" : undefined}
                          onClick={() => goTo(index)}
                          className="group inline-flex h-11 items-center px-1.5"
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "block h-px transition-all duration-500 ease-out group-hover:bg-white",
                              isCurrent ? "w-12 bg-white" : "w-6 bg-white/45",
                            )}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <span aria-hidden="true" className="w-7 text-end font-display text-xl text-white/60 tabular-nums">
                  {String(total).padStart(2, "0")}
                </span>
              </div>
              {/* The arrows, from the small breakpoint up; phones swipe or use the lines. */}
              <div className="flex items-center gap-2">
                <CarouselPrevious
                  label={t("previous")}
                  onClick={() => goTo(selectedIndex - 1)}
                  className={ARROW_CLASSES}
                />
                <CarouselNext label={t("next")} onClick={() => goTo(selectedIndex + 1)} className={ARROW_CLASSES} />
              </div>
            </div>
          ) : null}
        </Carousel>
      </div>

      {/* Announces the current slide when the visitor changes it, not while it plays itself. */}
      <p aria-live={shouldPlay ? "off" : "polite"} aria-atomic="true" className="sr-only">
        {positionText(selectedIndex)}
      </p>
    </section>
  );
}
