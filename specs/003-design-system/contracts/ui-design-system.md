# UI Contract: Design System, Hero, Style Guide

## Routes

| Path | Rendering | Robots | In nav |
|------|-----------|--------|--------|
| `/{locale}` (home) | Static | index | yes (existing) |
| `/{locale}/style-guide` | Static | `noindex, nofollow` | no |

Both locales (`en`, `ar`) for each; hreflang alternates via `buildPageMetadata`.

## Theme tokens (globals.css → Tailwind)

Colors as `bg-*`, `text-*`, `border-*`, `ring-*`: `background`, `foreground`, `card`,
`card-foreground`, `popover`, `popover-foreground`, `primary`, `primary-foreground`, `secondary`,
`secondary-foreground`, `accent`, `accent-foreground`, `leaf`, `muted`, `muted-foreground`,
`border`, `input`, `ring`, `destructive`, `success`, `warning`.
Fonts: `font-sans` (body), `font-display` (headings), switched per `:lang(ar)`.
Radius: `rounded-sm` … `rounded-2xl` from `--radius`. Shadow: `shadow-soft`.

The old names `brand`, `brand-soft`, `ink`, `line`, `surface` are removed; `muted` now means a
background color (text uses `muted-foreground`).

## Components (src/components/ui/)

| Component | Variants / props | Guarantees |
|-----------|------------------|------------|
| `Button` | `variant`: default, secondary, outline, ghost, link, destructive; `size`: sm, default, lg, icon; `asChild` | ≥ 44 px tall (except `sm` inline use with 44 px hit area), visible focus ring, disabled styles |
| `Input` | native input props, `aria-invalid` | 44 px tall, `input` border 3:1, error border when `aria-invalid` |
| `Label` | — | Associates with control |
| `Card` (+ Header/Title/Description/Content/Footer) | — | `bg-card`, soft shadow, `rounded-2xl` |
| `Alert` (+ Title/Description) | `variant`: default, destructive, success | `role` set by caller (`alert`/`status`) |
| ~~`Carousel`~~ | — | *Removed 2026-11-27 with the slider (and the Embla packages).* |

## Home hero (`HomeHero`, since 2026-11-27)

- A `<section aria-labelledby="hero-heading">` (`data-slot="home-hero"`), server-rendered, no
  JavaScript: one photo (`src/lib/home-hero.ts`) with a translated `alt`, preloaded.
- The twin word (`TwinWord`, the store's name in the other locale) across the top, centred,
  decorative and `aria-hidden`.
- At the foot on the reading-start side: the `h1` (`home.hero.heading`, `<em>` accent), the line
  (`home.hero.body`) and the shop button (`Link` to `/shop`, `home.hero.cta`).
- Translation keys: `home.hero.{heading,body,cta,alt}`.

## Home hero (`HeroSlider`), retired 2026-11-27

*Kept for history; replaced by `HomeHero` above.*


- Landmark: `<section aria-roledescription="carousel" aria-label={t("home.hero.label")}>`.
- Each slide: `role="group"`, `aria-roledescription="slide"`, `aria-label="{n} of {total}"`
  (translated, Western digits).
- Live region: polite announcement of the current slide when changed by the user; off while
  autoplay runs (WAI carousel pattern).
- Controls (all `<button>` with translated `aria-label`): previous, next, one dot per slide
  (`aria-current="true"` on the active dot), pause/play (`aria-pressed` not used; label switches
  between "Pause slideshow" / "Play slideshow").
- Keyboard: when focus is inside the hero, `ArrowRight`/`ArrowLeft` move to the next/previous
  slide in LTR and the reverse in RTL.
- Visual: previous arrow on the inline-start side, next on the inline-end side; chevrons
  mirrored with `rtl:rotate-180`.
- Shop button: `Link` to `/shop`, visible without JavaScript.

## Translation keys added

- `home.hero.*`: `label`, `cta`, `previous`, `next`, `goToSlide` (`{number}`), `slidePosition`
  (`{current}`, `{total}`), `pause`, `play`, `slides.<id>.{title,body,alt}`.
- `styleGuide.*`: page title/description, section headings, token labels, sample text in each
  locale, button and field state labels.
- `footer.tagline`.
