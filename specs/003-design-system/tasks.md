# Tasks: Garden Design System and Home Hero

**Input**: Design documents from `specs/003-design-system/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui-design-system.md, quickstart.md

**Tests**: Included. The plan adds a contrast unit test (FR-002/SC-002) and e2e tests for the hero
(SC-003) and style guide (SC-005); existing suites must keep passing (SC-006).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 = home hero, US2 = themed site, US3 = style guide

## Path Conventions

Single Next.js project: `src/`, `messages/`, `tests/` at the repository root.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Install runtime dependencies at exact versions from plan.md (`radix-ui@1.8.1`, `class-variance-authority@0.7.1`, `clsx@2.1.1`, `tailwind-merge@3.7.0`, `lucide-react@1.73.0`, `embla-carousel-react@8.6.0`, `embla-carousel-autoplay@8.6.0`) in package.json
- [X] T002 Create components.json (style `radix-nova`, `rtl: true`, `iconLibrary: lucide`, `tailwind.css: src/app/globals.css`, aliases `@/components/ui`, `@/lib/utils`) at the repository root (research R1)
- [X] T003 [P] Create `cn()` helper (clsx + tailwind-merge) in src/lib/utils.ts
- [X] T004 [P] Download the four CC0 photos at 2560 px wide into src/assets/images/hero/ (`tulip-garden.jpg`, `pink-peonies.jpg`, `pink-cosmos.jpg`, `ranunculus.jpg`), visually confirm no people/hands/faces, and record source URL, author, license, date in src/assets/images/CREDITS.md (research R6, FR-018, FR-019)

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: The theme and base components block all stories.

- [X] T005 Rewrite src/app/globals.css: hex CSS variables for every token in research R7 (`background` … `warning`, plus `card-foreground`, `popover`, `popover-foreground`), `--radius: 1rem`, `@theme inline` mapping to `--color-*`, `--radius-sm…2xl`, `--shadow-soft`, `--font-sans`/`--font-display` switched by `:lang(ar)`, base layer (body bg/fg, headings use `font-display`, `:focus-visible` ring with `--ring`), and `prefers-reduced-motion` guard
- [X] T006 Load display fonts (Cormorant Garamond 500/600 as `--font-display-latin`, Amiri 400/700 as `--font-display-arabic`) next to Inter and Noto Sans Arabic in src/app/[locale]/layout.tsx; restyle skip link with new tokens
- [X] T007 [P] Create token list (`COLOR_TOKENS` with `name`, `hex` "MUST equal the value in globals.css", `labelKey`, `group`), `CONTRAST_PAIRS` (`minRatio` 4.5 text, 3 field borders and focus ring), `TYPE_SCALE`, `RADIUS_SCALE`, `SPACING_SCALE` in src/lib/design-tokens.ts (data-model.md)
- [X] T008 [P] Write unit test that parses src/app/globals.css, asserts each `COLOR_TOKENS` hex matches, and asserts every `CONTRAST_PAIRS` ratio ≥ `minRatio` in tests/unit/theme-contrast.test.ts
- [X] T009 Add shadcn components with `npx shadcn@4.23.0 add button input label card alert carousel` into src/components/ui/
- [X] T010 Adapt src/components/ui/button.tsx: sizes `sm`/`default`/`lg`/`icon` with default and `lg` ≥ 44 px (`min-h-11`), pill radius, theme tokens, `secondary`/`outline`/`ghost`/`link`/`destructive` variants; no dark-mode classes (research R3)
- [X] T011 [P] Adapt src/components/ui/input.tsx (44 px, `border-input`, `aria-invalid` destructive border, disabled look) and src/components/ui/label.tsx
- [X] T012 [P] Adapt src/components/ui/card.tsx (`bg-card`, `rounded-2xl`, `shadow-soft`, `border-border`) and src/components/ui/alert.tsx (variants `default`, `destructive`, `success`)
- [X] T013 Adapt src/components/ui/carousel.tsx: labels via `previousLabel`/`nextLabel` props (no literal text), Embla `direction` from `useLocale()` + `getDirection`, ArrowLeft/ArrowRight reversed in RTL, unsubscribe both `select` and `reInit`
- [X] T014 Rename old utilities across src/ (`text-ink`→`text-foreground`, `text-muted`→`text-muted-foreground`, `*-brand`→`*-primary`, `bg-brand-soft`→`bg-secondary`, `border-line`→`border-border`, `bg-surface`→`bg-background`/`bg-card`, `bg-ink/40`→`bg-foreground/40`, `text-red-700`→`text-destructive`) and fix any remaining references (research R8)

**Checkpoint**: `npm run typecheck`, `npm run lint`, `npm run test` pass; every page renders with the new tokens.

---

## Phase 3: User Story 1 - Garden hero on the home page (Priority: P1) 🎯 MVP

**Goal**: Full-bleed flower photo slider with arrows, dots, swipe/drag, keyboard, pause/play, RTL mirroring, and reduced-motion behaviour.

**Independent Test**: Open `/en` and `/ar` at 360 px and 1280 px; every slide control works and goes the right way in each language (spec US1).

### Tests for User Story 1

- [X] T015 [P] [US1] E2E tests in tests/e2e/home-hero.spec.ts: first slide, heading, and Shop link visible (also with JavaScript disabled); next/previous wrap; dot selects slide and sets `aria-current`; ArrowRight/ArrowLeft in LTR and reversed in `/ar`; next arrow is on the inline-end side in both locales; mouse drag changes slide; pause button toggles label; with `reducedMotion: "reduce"` the slide does not change by itself; slide groups announce "n of 4"

### Implementation for User Story 1

- [X] T016 [P] [US1] Add `home.hero.*` keys (`label`, `cta`, `previous`, `next`, `goToSlide`, `slidePosition`, `pause`, `play`, `slides.<id>.title/body/alt` for the four slides) to messages/en.json and messages/ar.json; keep text general (no occasions or promotions)
- [X] T017 [P] [US1] Create `HERO_SLIDES` (ordered, read-only; `id`, static `image`, `messageKey` = `home.hero.slides.<id>`) in src/lib/hero-slides.ts
- [X] T018 [US1] Build client component src/components/home/hero-slider.tsx on ui/carousel: `loop`, slow duration, Autoplay 7 s with `stopOnInteraction`/`stopOnMouseEnter`/`stopOnFocusIn`, no autoplay and instant transitions under reduced motion, pause/play button, dots with `aria-current`, prev/next arrows at inline-start/inline-end, polite live region for user-initiated changes, hide controls when only one slide, gradient overlay for text contrast, slow zoom on the active slide (off under reduced motion)
- [X] T019 [US1] Render the hero from src/app/[locale]/page.tsx: server-translated slide text and alt, `next/image` `fill` + `sizes="100vw"` + `placeholder="blur"`, `preload` on slide 1 only, fixed hero height (`h-[78svh]` mobile, `lg:h-[86svh]`, max ~52rem), Shop `Button asChild` + `Link` to `/shop`; replace the old placeholder content and update `home.*` keys no longer used

**Checkpoint**: US1 is demoable on its own.

---

## Phase 4: User Story 2 - Garden-styled site in both languages (Priority: P1)

**Goal**: Header, footer, menus, placeholder pages, error pages, and auth pages share the theme with no behaviour changes.

**Independent Test**: Visit every existing page in both locales at 360 px and 1280 px; shared styles, no sideways scroll, Arabic fonts (spec US2); existing e2e suites pass.

### Implementation for User Story 2

- [X] T020 [P] [US2] Create the decorative SVG (stems, leaves, blooms from circles/ellipses/curves in rose, blush, leaf, butter yellow; `aria-hidden`; `rtl:-scale-x-100`) in src/components/decor/garden-border.tsx
- [X] T021 [US2] Restyle src/components/layout/site-header.tsx (cream 85 % + backdrop blur, hairline border, store name in `font-display`), src/components/layout/main-nav.tsx and src/components/layout/nav-link.tsx (soft active underline/pill), src/components/layout/language-switch.tsx
- [X] T022 [US2] Restyle src/components/layout/mobile-menu.tsx and src/components/layout/account-menu.tsx and src/components/layout/header-account.tsx with tokens (`bg-card`, `shadow-soft`, rounded), keeping ids, roles, labels, and behaviour unchanged
- [X] T023 [US2] Restyle src/components/layout/site-footer.tsx: garden border on top, blush background, store name in display face, `footer.tagline` (add to both message files), links and copyright
- [X] T024 [P] [US2] Restyle src/components/placeholder-page.tsx, src/app/[locale]/not-found.tsx, src/app/[locale]/error.tsx, src/app/[locale]/[...rest]/page.tsx and src/app/not-found.tsx with display headings and theme spacing; use `Button` for actions
- [X] T025 [US2] Auth shell: blush background section with soft decorative petals and a centred `Card` in src/app/[locale]/(auth)/layout.tsx; restyle src/app/[locale]/(auth)/loading.tsx and src/components/auth/auth-panel.tsx (display heading; `AUTH_LINK_CLASSES` with tokens)
- [X] T026 [US2] Move auth building blocks onto ui components without changing props or behaviour: src/components/auth/form-field.tsx and src/components/auth/password-field.tsx (`Label`, `Input`), src/components/auth/submit-button.tsx and src/components/auth/cooldown-submit.tsx (`Button` full width, spinner), src/components/auth/form-alert.tsx (`Alert`), src/components/auth/spinner.tsx
- [X] T027 [US2] Review every auth form and panel (src/components/auth/*-form.tsx, reset-link-invalid-panel.tsx, src/app/[locale]/(auth)/**/page.tsx) for leftover ad-hoc styles; run tests/e2e/sign-up.spec.ts, login.spec.ts, logout.spec.ts, password-reset.spec.ts, responsive.spec.ts, layout.spec.ts and fix any appearance-only selector breaks

**Checkpoint**: US1 + US2 complete; all existing e2e suites pass.

---

## Phase 5: User Story 3 - Style guide page (Priority: P2)

**Goal**: One page showing every token and component in both languages, hidden from nav and search.

**Independent Test**: Open `/en/style-guide` and `/ar/style-guide`; all sections present with translated labels; `noindex` meta (spec US3).

### Tests for User Story 3

- [X] T028 [P] [US3] E2E tests in tests/e2e/style-guide.spec.ts: both locales return 200 with headings for colors, typography, spacing and radius, buttons, form fields, alerts, cards; one swatch per `COLOR_TOKENS` entry showing its hex; `meta[name=robots]` contains `noindex`; no nav link to the page

### Implementation for User Story 3

- [X] T029 [P] [US3] Add `styleGuide.*` keys (title, description, intro, section headings, token labels, type samples in each script, button/field state labels, sample card and alert text) to messages/en.json and messages/ar.json
- [X] T030 [P] [US3] Create specimen components in src/components/style-guide/ (`color-swatch.tsx`, `section.tsx`, `field-states.tsx` — a client component only if needed for the focus demo)
- [X] T031 [US3] Build src/app/[locale]/style-guide/page.tsx: `resolveLocale`, `generateMetadata` via `buildPageMetadata({ noIndex: true, href: "/style-guide" })`, sections for colors (from `COLOR_TOKENS`), typography (`TYPE_SCALE` in English and Arabic faces), spacing and radius, buttons (every variant × size, disabled, loading), fields (normal, focused, error, disabled), alerts, cards, and the garden illustration; not added to `NAV_ITEMS`

**Checkpoint**: All stories complete.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T032 [P] Update CLAUDE.md: theme token names (replace `brand`/`ink`/`muted`/`line`/`surface`), fonts, `src/components/ui/` (shadcn, rtl mode, edited copies), `src/assets/images/` + CREDITS.md, `/style-guide`
- [X] T033 Run `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:e2e`; fix failures
- [X] T034 Visual review with screenshots of home, login, sign-up, shop, style guide in `en` and `ar` at 360 px and 1280 px (quickstart.md steps 1–5); fix overflow, contrast, and RTL issues

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup (T001–T004) → Foundational (T005–T014) → US1, US2, US3 → Polish.
- T009 needs T001–T003; T010–T013 need T009; T014 needs T005.

### User Story Dependencies

- **US1**: needs Foundational (Button, Carousel, tokens).
- **US2**: needs Foundational; independent of US1.
- **US3**: needs Foundational; shows the illustration from T020 (US2) if present, otherwise that section is added when T020 lands.

### Within Each User Story

- Message keys and data modules before components; components before pages; tests written alongside and run at the checkpoint.

### Parallel Opportunities

- T003 ∥ T004; T007 ∥ T008 ∥ T011 ∥ T012.
- US1 T015 ∥ T016 ∥ T017; US2 T020 ∥ T024; US3 T028 ∥ T029 ∥ T030.
- US1, US2, US3 can proceed in parallel after Phase 2 (they touch different files, except both message files — merge carefully).

## Parallel Example: User Story 1

```text
T015 tests/e2e/home-hero.spec.ts
T016 messages/en.json + messages/ar.json (home.hero.*)
T017 src/lib/hero-slides.ts
```

## Implementation Strategy

### MVP First (User Story 1 Only)

Setup → Foundational → US1: the theme plus the hero is a demoable first impression.

### Incremental Delivery

1. Theme + components (Foundational) — every page picks up new colors and fonts.
2. US1 hero → demo.
3. US2 header/footer/auth polish → run full e2e.
4. US3 style guide → reference for future features.

### Parallel Team Strategy

After Foundational: one person on the hero, one on layout/auth, one on the style guide.

## Phase 7: Design review revisions (2026-11-15)

- [X] T035 [US1] Replace hero photos with darker, fuller CC0 garden/bouquet photos, graded for one mood; update src/assets/images/CREDITS.md
- [X] T036 [US1] Per-slide centered text (eyebrow, heading, line, button) that rises in after the slide settles, in src/components/home/hero-slider.tsx and messages; remove the corner caption
- [X] T037 [US1] Bare chevron arrows without circles; smaller dots
- [X] T038 [US2] Two-way "EN | عربي" sliding language switch in src/components/layout/language-switch.tsx
- [X] T039 Update tests/e2e/home-hero.spec.ts and tests/e2e/language.spec.ts for the revisions

## Phase 8: Polish round (2026-11-15)

- [X] T040 [US1] One fixed, centered hero welcome with no entrance animation; shorter hero on phones
- [X] T041 [US2] Crisper corners: --radius 0.5rem; buttons, inputs, and header controls rounded-sm; cards and menus rounded-lg
- [X] T042 [US2] Finer header icons (1.25 strokes): bag, account, two-line menu, close
- [X] T043 [US2] Footer meadow sits in a cream-to-blush fade instead of a hard edge; footer links aligned on phones
- [X] T044 [US2] Fix: header backdrop blur moved to a pseudo-element so the mobile menu panel is no longer squashed
- [X] T045 [US2] Decorative blobs fade out at the bottom instead of being cut off
- [X] T046 [US1] Load hero photos after the first one 2 s after the page settles (or on first interaction), so they don't slow the next navigation

## Phase 9: Third design round (2026-11-15), guided by brambleandwild.com and urbanstems.com

- [X] T047 [US1] Each hero slide carries its own fixed text and button (travels with the photo, no animation); non-current slides inert; no arrows on phones; simple round dots; brisk slide change; zoom animation removed
- [X] T048 [US2] Typefaces: Cinzel capitals (logo, hero titles), Cormorant Garamond headings at lighter weight, Mulish body; Arabic: Amiri regular headings, Tajawal body
- [X] T049 [US2] `label-caps` utility; rectangular buttons, nav, and labels in small tracked capitals; no button shadow
- [X] T050 [US2] Thin Lucide line icons (bag, account, menu, close); quiet colour-only hovers; 150–200 ms transitions
- [X] T051 [US2] Centered heading block on placeholder, 404, and error pages
- [X] T052 [US3] Style guide shows the new faces; tests updated

## Notes

- Do not build hover image switch, galleries, reviews, 360° view, videos, or journey UI (FR-023).
- Every new string goes into both message files (parity test); no literal JSX text (lint).
- Only logical direction utilities (unit test).
