"use client";

import Autoplay from "embla-carousel-autoplay";
import { PauseIcon, PlayIcon } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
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
import { HERO_AUTOPLAY_DELAY_MS, HERO_SLIDES } from "@/lib/hero-slides";
import { cn } from "@/lib/utils";

/** Bare, thin chevrons: no circle, just a soft shadow so they read on any photo. */
const ARROW_CLASSES =
  "hidden size-14 border-0 bg-transparent text-white/75 shadow-none drop-shadow-[0_1px_3px_rgb(0_0_0/0.45)] transition-colors duration-150 hover:bg-transparent hover:text-white focus-visible:text-white sm:inline-flex [&_svg]:size-9 [&_svg]:stroke-1";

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

/** "auto" follows the motion preference; the pause/play button sets an explicit choice. */
type PlayChoice = "auto" | "paused" | "playing";

/**
 * Home hero: full-bleed garden photos (specs/003-design-system US1, FR-011–FR-017,
 * contracts/ui-design-system.md "Home hero"). Arrows, dots, swipe/drag, and arrow keys change
 * slides and mirror in RTL. Autoplay is slow, pauses while the pointer or focus is inside,
 * stops for good once the visitor drags or uses a control, and never starts by itself when
 * reduced motion is requested. Every slide carries its own text, which travels with its photo;
 * the first slide's heading is the page's h1. Slides that are not showing are inert, so their
 * buttons can't take focus. The first slide renders on the server.
 */
export function HeroSlider() {
  const t = useTranslations("home.hero");
  const prefersReducedMotion = usePrefersReducedMotion();
  const [api, setApi] = useState<CarouselApi>();
  const [autoplay] = useState(() =>
    Autoplay({
      delay: HERO_AUTOPLAY_DELAY_MS,
      playOnInit: false,
      // Hover and focus are handled below so they pause instead of stopping for good.
      stopOnInteraction: true,
      stopOnMouseEnter: false,
      stopOnFocusIn: false,
    }),
  );
  const [choice, setChoice] = useState<PlayChoice>("auto");
  const [isHovering, setIsHovering] = useState(false);
  const [hasFocusInside, setHasFocusInside] = useState(false);
  const [canLoadAllPhotos, setCanLoadAllPhotos] = useState(false);

  const total = HERO_SLIDES.length;
  const hasControls = total > 1;
  const isPaused =
    choice === "paused" || (choice === "auto" && prefersReducedMotion);
  const shouldPlay = hasControls && !isPaused && !isHovering && !hasFocusInside;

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
      className="relative isolate h-[min(64svh,34rem)] min-h-[25rem] overflow-hidden bg-foreground sm:h-[min(78svh,46rem)] sm:min-h-[30rem] lg:h-[min(86svh,56rem)]"
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onFocus={() => setHasFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHasFocusInside(false);
        }
      }}
    >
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
                  // Until then, the photo's tiny preview stands in for it (stretched, it reads as a
                  // soft blur; a CSS blur filter here would be costly to paint).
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
                    sizes="100vw"
                    // An image mode, not placeholder text (the lint rule only means the latter).
                    placeholder={"blur"}
                    preload={index === 0}
                    draggable={false}
                    className="object-cover select-none"
                  />
                )}
                {/* An even veil, as in the references, so white text reads on any photo. */}
                <div aria-hidden="true" className="absolute inset-0 bg-black/40" />

                {/* This slide's own text; it travels with the photo. */}
                <div className="absolute inset-0 flex items-center justify-center px-6 pb-8 text-center select-none sm:px-24 sm:pb-10">
                  <div className="flex max-w-3xl flex-col items-center text-white">
                    <p className="label-caps font-caps font-normal text-white/85">
                      {t(`slides.${slide.id}.eyebrow`)}
                    </p>
                    <Heading
                      id={index === 0 ? "hero-heading" : undefined}
                      className="mt-4 font-caps text-[1.7rem] leading-[1.25] font-normal tracking-[0.14em] text-white uppercase sm:text-5xl lg:text-6xl [&:lang(ar)]:text-5xl [&:lang(ar)]:leading-[1.45] sm:[&:lang(ar)]:text-6xl lg:[&:lang(ar)]:text-7xl"
                    >
                      {t(`slides.${slide.id}.heading`)}
                    </Heading>
                    <p className="mt-4 max-w-lg text-base leading-relaxed text-white/90 sm:mt-5 sm:text-lg">
                      {t(`slides.${slide.id}.body`)}
                    </p>
                    <Button
                      asChild
                      variant="outline"
                      size="lg"
                      className="mt-6 border-white/90 bg-transparent text-white hover:border-white hover:bg-white hover:text-foreground sm:mt-8"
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
          <>
            {/* Side arrows from the small breakpoint up; phones swipe or use the dots. */}
            <CarouselPrevious
              label={t("previous")}
              onClick={() => goTo(selectedIndex - 1)}
              className={cn(ARROW_CLASSES, "lg:start-6")}
            />
            <CarouselNext
              label={t("next")}
              onClick={() => goTo(selectedIndex + 1)}
              className={cn(ARROW_CLASSES, "lg:end-6")}
            />

            <div className="absolute inset-x-0 bottom-2 z-20 flex items-center justify-center sm:bottom-4">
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
                        className="group inline-flex h-11 w-7 items-center justify-center"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "block size-1.5 rounded-full transition-all duration-200 group-hover:bg-white",
                            isCurrent ? "scale-150 bg-white" : "bg-white/50",
                          )}
                        />
                      </button>
                    </li>
                  );
                })}
              </ol>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={isPaused ? t("play") : t("pause")}
                onClick={() => setChoice(isPaused ? "playing" : "paused")}
                className="text-white/70 hover:bg-transparent hover:text-white [&_svg]:size-3.5 [&_svg]:stroke-[1.5]"
              >
                {isPaused ? <PlayIcon aria-hidden="true" /> : <PauseIcon aria-hidden="true" />}
              </Button>
            </div>
          </>
        ) : null}
      </Carousel>

      {/* Announces the current slide when the visitor changes it, not while it plays itself. */}
      <p aria-live={shouldPlay ? "off" : "polite"} aria-atomic="true" className="sr-only">
        {positionText(selectedIndex)}
      </p>
    </section>
  );
}
