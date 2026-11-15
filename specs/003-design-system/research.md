# Research: Garden Design System and Home Hero

**Feature**: `003-design-system` | **Date**: 2026-11-15

Each entry: Decision, Rationale, Alternatives considered.

## R1. Component library setup (shadcn/ui on Next 16 + Tailwind 4)

- **Decision**: Use the shadcn CLI 4.23.0 with the `radix-nova` style, `rtl: true`, Lucide icons,
  and aliases under `@/components/ui` and `@/lib/utils`. Write `components.json` and
  `src/lib/utils.ts` by hand (instead of `shadcn init`) so the CLI does not rewrite the existing
  `globals.css`, fonts, or layout; then add components with `npx shadcn@4.23.0 add …`. Generated
  files are reviewed and edited like any other source file (they are copied into the repo, not a
  package).
- **Rationale**: The constitution mandates shadcn/ui (Principle VII). `rtl: true` makes the CLI
  emit logical utilities (`ms-*`, `start-*`, `rtl:rotate-180`), which the existing
  `no-physical-direction-classes` test requires. A dry run showed `shadcn init` prompts
  interactively and wants to own `globals.css`; hand-writing the two config files avoids both.
- **Alternatives considered**: `shadcn init --defaults` (uses Base UI, not Radix; rewrites CSS);
  hand-written components without shadcn (violates Principle VII).

## R2. Which shadcn components, and what to keep custom

- **Decision**: Add `button`, `input`, `label`, `card`, `alert`, `carousel`. Keep the existing
  custom account menu and mobile menu and restyle them with theme tokens; do **not** replace
  them with Radix `DropdownMenu`/`Sheet`.
- **Rationale**: The two menus have tested keyboard, focus, route-change, and outside-click
  behaviour (002 FR-020–FR-022, `login.spec.ts`, `logout.spec.ts`, `responsive.spec.ts`).
  Swapping them would change roles and focus handling for no user benefit in this feature and
  risks SC-006 ("auth behaviour unchanged"). The spec's FR-005 is satisfied by themed versions.
- **Alternatives considered**: Radix DropdownMenu + Sheet (more dependencies, behaviour changes,
  e2e rewrites).

## R3. Required edits to generated shadcn code

- **Decision**:
  1. `carousel.tsx`: remove hardcoded `"Previous slide"`/`"Next slide"` (lint rule
     `react/jsx-no-literals`), take labels via props; pass `direction` to Embla from the
     document direction; make ArrowLeft/ArrowRight follow reading direction in RTL; clean up
     both `select` and `reInit` listeners.
  2. `button.tsx`: raise sizes to meet the 44 px touch-target rule used across the site
     (`min-h-11`), add a `loading` look via the existing `Spinner`, and use theme radius.
  3. `input.tsx`: height 44 px, theme border token with 3:1 contrast, `aria-invalid` styles.
- **Rationale**: Project rules (no literal text, RTL, keyboard, 44 px targets) override the
  library's defaults; shadcn components are meant to be edited.
- **Alternatives considered**: Wrapping generated components instead of editing them (two layers
  for every component, no gain).

## R4. Hero slider engine

- **Decision**: Embla Carousel through shadcn's `carousel` (`embla-carousel-react` 8.6.0) plus
  `embla-carousel-autoplay` 8.6.0, with `loop: true`, `direction: "rtl"` in Arabic, and
  `duration` tuned for a slow, soft glide. Autoplay delay 7 s, `stopOnInteraction`,
  `stopOnMouseEnter`, `stopOnFocusIn`; a pause/play button toggles it; it is never started when
  `prefers-reduced-motion: reduce` matches, and the slide transition becomes instant
  (`duration` minimal) in that case.
- **Rationale**: Embla gives touch swipe, mouse drag, loop, native RTL, and vertical-scroll
  passthrough (edge cases in the spec) in ~7 kB; it's what shadcn's carousel already uses.
- **Alternatives considered**: Swiper (larger, its own CSS); hand-rolled pointer handling
  (re-implements drag physics and scroll locking); CSS scroll-snap only (no reliable loop or
  autoplay control).

## R5. No-JavaScript first paint and layout stability (FR-016, SC-004)

- **Decision**: The hero is rendered on the server: the slider's client component receives
  server-rendered slides. Before hydration, Embla's container is a plain flex row with
  `overflow-hidden`, so slide 1 shows full-width with its text and shop link. Photos use
  `next/image` with static imports (intrinsic size + automatic blur placeholder), `fill` inside
  a fixed-height hero, `sizes="100vw"`; slide 1 uses `preload` (Next 16 replacement for the
  deprecated `priority`) and the others lazy-load.
- **Rationale**: Static import gives width/height and `blurDataURL` without extra tooling; a
  fixed hero height means no layout shift; `preload` on the LCP image meets SC-004.
- **Alternatives considered**: CSS background images (no responsive `srcset`, no blur);
  `priority` (deprecated in Next 16 per `node_modules/next/dist/docs/.../image.md`).

## R6. Placeholder photos (FR-018, FR-019, SC-007)

- **Decision**: Four CC0 photos from Wikimedia Commons, downloaded at 2560 px wide and stored
  under `src/assets/images/hero/`, each visually checked for people, hands, faces, and
  religious themes. Sources and licenses go in `src/assets/images/CREDITS.md`.

  | File | Subject | Commons file | License |
  |------|---------|--------------|---------|
  | `tulip-garden.jpg` | Sunlit bed of tulips | `Tulips!! (Unsplash).jpg` | CC0 |
  | `pink-peonies.jpg` | Pink peonies in green leaves | `Peonies - Arlington, MA - 03.jpg` | CC0 |
  | `pink-cosmos.jpg` | Pink cosmos on dark foliage | `Pink Cosmos Flowers in Bloom.jpg` | CC0 |
  | `ranunculus.jpg` | Blush and white ranunculus | `Rural bouquet (Unsplash).jpg` | CC0 |

- **Rationale**: CC0 needs no visible attribution and allows commercial use; bundling them
  avoids third-party requests at runtime. Rejected candidates included one with a person in a
  field (Principle VII).
- **Alternatives considered**: Unsplash API (needs an API key and its own attribution rules);
  CC BY-SA photos (visible attribution and share-alike obligations).

## R7. Palette (FR-001, FR-002)

- **Decision**: A warm, light garden palette, defined once as hex CSS variables in
  `globals.css` and mapped to Tailwind with `@theme inline`, using shadcn token names:

  | Token | Hex | Role |
  |-------|-----|------|
  | `background` | `#FBF7F2` | Cream page background |
  | `foreground` | `#24302A` | Deep moss ink for text |
  | `card` / `popover` | `#FFFFFF` | Raised surfaces |
  | `primary` | `#9B3B60` | Deep rose: buttons, links, focus |
  | `primary-foreground` | `#FFFFFF` | Text on primary |
  | `secondary` | `#F7E6EA` | Petal blush backgrounds |
  | `secondary-foreground` | `#6B2443` | Text on blush |
  | `accent` | `#E4EEE3` | Soft leaf backgrounds |
  | `accent-foreground` | `#2F4A37` | Text on leaf |
  | `leaf` | `#4D6B50` | Stems, leaves, decorative green |
  | `muted` | `#F3EDE6` | Quiet panels |
  | `muted-foreground` | `#5F5A55` | Secondary text |
  | `border` | `#E7DDD2` | Dividers, card edges (decorative) |
  | `input` | `#8E8279` | Form field borders (≥ 3:1) |
  | `ring` | `#9B3B60` | Focus ring |
  | `destructive` | `#B42318` | Errors |
  | `success` | `#2E6B3B` | Success |
  | `warning` | `#8A5300` | Warnings |

  Every text/background pair used is checked by a unit test that computes WCAG contrast from
  the hex values in `globals.css` (4.5:1 text, 3:1 field borders and focus ring).
- **Rationale**: Cream and blush with leaf green match the "entering a garden" mood without the
  dark, moody look of the hero reference; hex in CSS keeps the test simple.
- **Alternatives considered**: OKLCH values as shadcn defaults (harder to test, no benefit at this
  size); keeping the old `brand`/`ink`/`line` names next to shadcn names (two vocabularies; the
  old `muted` clashes with shadcn's `muted`).

## R8. Token rename

- **Decision**: Replace old utilities across `src/`: `text-ink`→`text-foreground`,
  `text-muted`→`text-muted-foreground`, `text-brand`/`bg-brand`/`border-brand`→`*-primary`,
  `bg-brand-soft`→`bg-secondary`, `border-line`→`border-border`, `bg-surface`→`bg-background`
  or `bg-card`, `bg-ink/40`→`bg-foreground/40`; `text-red-700`→`text-destructive`. Update
  CLAUDE.md's theme-color list.
- **Rationale**: One vocabulary, shared with every shadcn component.

## R9. Typefaces (FR-003)

- **Decision**: Through `next/font/google` (self-hosted at build time):
  - Latin display: **Cormorant Garamond** 500/600 (`--font-display-latin`)
  - Latin body: **Inter** (already used; `--font-latin`)
  - Arabic display: **Amiri** 400/700 (`--font-display-arabic`)
  - Arabic body: **Noto Sans Arabic** (already used; `--font-arabic`)

  `--font-sans` and `--font-display` change by `:lang(ar)`, so `font-display` picks the right
  face per locale. Arabic gets a slightly larger line-height for headings.
- **Rationale**: Cormorant gives the soft, elegant serif tone of the references; Amiri is a
  classical Naskh with similar refinement; keeping the body faces avoids churn and they read
  well at small sizes.
- **Alternatives considered**: Playfair Display (heavier contrast, less delicate); Aref Ruqaa
  (too ornate for headings in forms); IBM Plex Sans Arabic (fine, but no gain over Noto).

## R10. Radius, spacing, shadows

- **Decision**: `--radius: 1rem`, with `sm/md/lg/xl/2xl` derived (0.5, 0.75, 1, 1.25, 1.5 rem);
  pill shape for buttons and slider dots. Spacing keeps Tailwind's 4 px scale; the style guide
  documents the steps used for sections (`py-16`/`lg:py-24`) and containers (`max-w-6xl`,
  `px-4`/`sm:px-6`). One soft shadow token `--shadow-soft` with a rose-tinted shadow.
- **Rationale**: Rounded, soft shapes fit the delicate mood; Tailwind's scale already works.

## R11. Decorative illustration (FR-008)

- **Decision**: One inline SVG component (`garden-border.tsx`) of stems, leaves, and blooms built
  from circles, ellipses, and curves, in rose, blush, leaf, and butter-yellow; `aria-hidden`,
  scales to width, mirrors in RTL with `rtl:-scale-x-100`. Used at the top of the footer and
  shown on the style guide.
- **Rationale**: Matches the "delicate, colorful, simple shapes, no people" content rule; inline
  SVG costs no requests.

## R12. Header on the home page

- **Decision**: Keep one sticky header on all pages, cream at 85 % opacity with backdrop blur and
  a hairline border; the hero sits directly below it.
- **Rationale**: FR-007 allows but does not require an overlay header; an overlay would require a
  client-side pathname check in the layout header and new contrast rules for each photo.

## R13. Style guide route

- **Decision**: `src/app/[locale]/style-guide/page.tsx`, static, `noIndex: true` via
  `buildPageMetadata`, not added to `NAV_ITEMS`. Swatch data, type scale, and radius list come
  from one constant module (`src/lib/design-tokens.ts`) so the guide and the contrast test use the
  same list of token names.
